// Windows integration test: compile with Tray.cs and the framework, without starting
// the collector, registering a global shortcut or touching the user's settings.
using System;
using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal sealed class DashboardWindow : Form {
    public event Action<Uri> Started;
    public event Action<bool> PowerChanged;
    public event Action ToggleHidden,ExitRequested;
    public bool BindShortcut(){return false;}
    public void Present(string page){Show();}
    public void Quit(){Close();}
    protected override void OnFormClosing(FormClosingEventArgs e){
        if(ExitRequested!=null)ExitRequested();
        base.OnFormClosing(e);
    }
}
internal sealed class PetWindow : Form {
    public event Action<long> Performed;
    public void Disconnect(){Hide();}
    public readonly Action RightClick;
    public PetWindow(Action menu,Action open){RightClick=menu;}
    public Screen Display { get{return Screen.PrimaryScreen;} }
    public void UpdateScene(Scene scene,bool hidden){}
    public void RefreshVisibility(bool hidden){}
    public void MoveTo(Screen display){}
    public void MenuOpen(bool open){}
    public void Reload(){}
}

internal static class TrayMenuTest {
    private delegate bool WindowVisitor(IntPtr hwnd,IntPtr data);
    [DllImport("user32.dll")] private static extern bool EnumThreadWindows(uint thread,WindowVisitor visitor,IntPtr data);
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] private static extern int GetGuiResources(IntPtr process,int flags);
    private const BindingFlags Private=BindingFlags.Instance|BindingFlags.NonPublic;
    private static ContextMenuStrip Open(PetWindow pet){
        pet.RightClick();
        ContextMenuStrip result=null;
        EnumThreadWindows(GetCurrentThreadId(),delegate(IntPtr hwnd,IntPtr data){
            var menu=Control.FromHandle(hwnd) as ContextMenuStrip;
            if(menu!=null&&menu.Visible)result=menu;
            return true;
        },IntPtr.Zero);
        if(result==null)throw new Exception("No visible pop-up");
        return result;
    }
    private static void Test(TrayApplicationContext app,bool exitOnly){
        var pet=(PetWindow)app.GetType().GetField("pets",Private).GetValue(app);
        pet.Show();
        if(!exitOnly){
            var scene=new Scene{settings=new PetConfig{enabled=true,size=100,area="fixed",opacity=100}};
            app.GetType().GetField("scene",Private).SetValue(app,scene);
            var reasons=new[]{ToolStripDropDownCloseReason.AppClicked,ToolStripDropDownCloseReason.AppFocusChange,
                ToolStripDropDownCloseReason.Keyboard,ToolStripDropDownCloseReason.ItemClicked};
            int handles=0;
            for(int i=0;i<80;i++){
                scene.settings.visits=i%2==0?"off":"quiet";
                scene.settings.recordBonds=i%2==1;
                var menu=Open(pet);
                if(i==0)Console.WriteLine("First menu opened");
                if(i==8)handles=GetGuiResources(Process.GetCurrentProcess().Handle,0);
                var range=(ToolStripMenuItem)menu.Items["range"];
                if(!((ToolStripMenuItem)range.DropDownItems[1]).Checked)
                    throw new Exception("Stale activity range");
                var options=(ToolStripMenuItem)menu.Items["petOptions"];
                var visits=(ToolStripMenuItem)options.DropDownItems["visits"];
                if(!((ToolStripMenuItem)visits.DropDownItems[i%2==0?3:2]).Checked||
                    ((ToolStripMenuItem)options.DropDownItems["recordBonds"]).Checked!=scene.settings.recordBonds)
                    throw new Exception("Stale interaction settings");
                if(i%3==1)range.ShowDropDown();
                if(i%5==3){
                    pet.RightClick();
                    if(menu.Visible)throw new Exception("Right click did not dismiss");
                }
                menu.Close(reasons[i%reasons.Length]);
                if(menu.Visible)throw new Exception("Menu did not close");
            }
            int delta=GetGuiResources(Process.GetCurrentProcess().Handle,0)-handles;
            Console.WriteLine("80 menu cycles OK, GDI delta "+delta);
            if(delta>10)throw new Exception("Menu handles are accumulating");
            var last=Open(pet);
            last.Items[last.Items.Count-1].PerformClick();
        }else{
            Application.Exit();
            Console.WriteLine("Application.Exit with both windows open OK");
        }
    }
    [STAThread] public static int Main(string[] args){
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try{
            using(var app=new TrayApplicationContext()){
                app.MainForm.BeginInvoke(new Action(delegate{
                    try{Test(app,args.Length>0);}
                    catch(Exception error){
                        Console.Error.WriteLine(error);
                        Environment.Exit(1);
                    }
                }));
                Application.Run(app);
            }
            return 0;
        }catch(Exception e){
            Console.Error.WriteLine(e);
            return 1;
        }
    }
}
