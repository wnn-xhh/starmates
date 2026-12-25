using System;
using System.Drawing;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Win32;

#pragma warning disable 0649 // Public fields populated by JavaScriptSerializer
internal class PetConfig {
    public bool enabled, dialogue, crowns, pass, fullScreen, paused;
    public int size, opacity;
    public string mode, area;
}
internal class Pet {
    public string id, name, color, status, action, line, model;
    public string[] tapLines;
    public int[] desk;
    public int count, active, waiting, level, round, item, minutes;
    public string phase;
    public long changed, finished, leave;
    public long serial, tokens, until;
}
internal class Scene {
    public PetConfig settings;
    public Pet[] pets;
    public string crown, demo;
    public int hiddenCount, packsVersion;
}

#pragma warning restore 0649
// The hidden dashboard keeps its HWND for activation broadcasts and the global shortcut.
internal sealed class TrayApplicationContext : ApplicationContext {
    private readonly DashboardWindow dashboard = new DashboardWindow();
    private readonly NotifyIcon tray = new NotifyIcon();
    // WinForms still uses the drop-down handle after Closed returns.
    // Both right-click entry points share the menu for the lifetime of the UI.
    private readonly ContextMenuStrip menu = new ContextMenuStrip { Font=SystemFonts.MenuFont };
    private readonly System.Windows.Forms.Timer dismiss = new System.Windows.Forms.Timer { Interval=40 };
    private MouseButtons lastButtons;
    private Task visibilityUpdate=Task.CompletedTask;
    private readonly HttpClient client = new HttpClient(new HttpClientHandler { UseProxy=false });
    private readonly CancellationTokenSource cancel = new CancellationTokenSource();
    private readonly PetWindow pets;
    private Scene scene;
    private bool hidden, hotkey, stopped;
    private const string Startup = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string Command = "StarMates";
    internal TrayApplicationContext(){
        MainForm=dashboard;
        pets=new PetWindow(ShowMenu,delegate{dashboard.Present(null);});
        pets.VisibleChanged+=delegate{
            if(stopped||client.BaseAddress==null)return;
            visibilityUpdate=ReportVisibility(visibilityUpdate,pets.Visible);
        };
        menu.Opening+=delegate(object sender,System.ComponentModel.CancelEventArgs e){
            if(stopped){e.Cancel=true;return;}
            PopulateMenu();
            e.Cancel=false;
        };
        menu.Opened+=delegate{lastButtons=Control.MouseButtons;dismiss.Start();};
        menu.Closed+=delegate{dismiss.Stop();};
        dismiss.Tick+=delegate{
            // Non-activating pets may not receive clicks sent to other windows.
            var buttons=Control.MouseButtons;
            if((buttons & ~lastButtons)!=0&&!OverMenu(menu,Cursor.Position))
                menu.Close(ToolStripDropDownCloseReason.AppClicked);
            lastButtons=buttons;
        };
        dashboard.ToggleHidden+=Toggle;
        dashboard.ExitRequested+=Stop;
        dashboard.Started+=delegate(Uri url){
            client.BaseAddress=url;
            hotkey=dashboard.BindShortcut();
            tray.Icon=dashboard.Icon;
            tray.Text="伴工室 · StarMates";
            tray.DoubleClick+=delegate{dashboard.Present(null);};
            // NotifyIcon hands foreground ownership to its native tray window.
            tray.ContextMenuStrip=menu;
            tray.Visible=true;
            Listen();
        };
        dashboard.Show();
    }
    private void Toggle(){hidden=!hidden;pets.RefreshVisibility(hidden);}
    private async Task ReportVisibility(Task previous,bool visible){
        await previous;
        if(!stopped)await Post("visibility","visible",visible);
    }
    private async void Change(string key,object val){await Post("settings",key,val);}
    private async Task Post(string route,string key,object val){
        try{
            var body="{\""+key+"\":"+new JavaScriptSerializer().Serialize(val)+"}";
            using(var content=new StringContent(body,Encoding.UTF8)){
                content.Headers.ContentType=new System.Net.Http.Headers.MediaTypeHeaderValue("application/json");
                using(var request=new HttpRequestMessage(HttpMethod.Post,"api/pet/"+route)){
                    request.Headers.Add("Origin",client.BaseAddress.GetLeftPart(UriPartial.Authority));
                    request.Content=content;
                    using(var response=await client.SendAsync(request,cancel.Token)) response.EnsureSuccessStatusCode();
                }
            }
        }catch(Exception){if(!stopped&&route=="settings")tray.ShowBalloonTip(3000,"伴工室","设置未保存，请重试。",ToolTipIcon.Warning);}
    }
    private async void Listen(){
        var json=new JavaScriptSerializer();
        while(!stopped){
            try{
                using(var response=await client.GetAsync("api/live",HttpCompletionOption.ResponseHeadersRead,cancel.Token)){
                    response.EnsureSuccessStatusCode();
                    using(var r=new StreamReader(await response.Content.ReadAsStreamAsync(),Encoding.UTF8)){
                        string line;
                        while(!stopped&&(line=await r.ReadLineAsync())!=null){
                            if(stopped||!line.StartsWith("data: "))continue;
                            scene=json.Deserialize<Scene>(line.Substring(6));
                            pets.UpdateScene(scene,hidden);
                        }
                    }
                }
            }catch(Exception ex){System.Diagnostics.Trace.WriteLine(ex.GetType().Name);}
            if(!stopped){pets.Hide();await Task.Delay(2000);}
        }
    }
    private static void Item(ToolStripItemCollection items,string name,bool check,Action action){
        var item=new ToolStripMenuItem(name){Checked=check};
        item.Click+=delegate{action();};
        items.Add(item);
    }
    private static bool OverMenu(ToolStripDropDown root,Point point){
        if(root.Bounds.Contains(point))return true;
        foreach(ToolStripItem item in root.Items){
            var sub=item as ToolStripDropDownItem;
            if(sub!=null&&sub.HasDropDownItems&&sub.DropDown.Visible&&OverMenu(sub.DropDown,point))return true;
        }
        return false;
    }
    private void ShowMenu(){
        if(stopped)return;
        if(menu.Visible){menu.Close();return;}
        menu.Show(Cursor.Position);
    }
    private void PopulateMenu(){
        var items=menu.Items;
        // Refresh checked states and monitor list only after the previous close has finished.
        for(int i=items.Count-1;i>=0;i--)items[i].Dispose();
        Item(items,"打开伴工室",false,delegate{dashboard.Present("overview");});
        Item(items,"成员图鉴",false,delegate{dashboard.Present("crew");});
        Item(items,"伙伴排行",false,delegate{dashboard.Present("ranking");});
        Item(items,"桌宠小剧场",false,delegate{dashboard.Present("office");});
        Item(items,"偏好设置",false,delegate{dashboard.Present("settings");});
        if(scene!=null){
            var s=scene.settings;
            items.Add(new ToolStripSeparator());
            var range=new ToolStripMenuItem("活动范围"){Name="range"};
            items.Add(range);
            Item(range.DropDownItems,"任务栏",s.area=="taskbar",()=>Change("area","taskbar"));
            Item(range.DropDownItems,"固定位置",s.area=="fixed",()=>Change("area","fixed"));
            Item(range.DropDownItems,"桌面活动",s.area=="free",()=>Change("area","free"));
            var screens=new ToolStripMenuItem("显示器");items.Add(screens);
            foreach(var display in Screen.AllScreens){
                var selected=display;
                Item(screens.DropDownItems,selected.DeviceName,pets.Display.DeviceName==selected.DeviceName,()=>pets.MoveTo(selected));
            }
            var size=new ToolStripMenuItem("角色大小");items.Add(size);
            foreach(int value in new int[]{50,75,100,125,150}){
                int n=value;Item(size.DropDownItems,n+"%",s.size==n,()=>Change("size",n));
            }
            var opacity=new ToolStripMenuItem("透明度");items.Add(opacity);
            foreach(int value in new int[]{40,60,80,100}){
                int n=value;Item(opacity.DropDownItems,n+"%",s.opacity==n,()=>Change("opacity",n));
            }
            Item(items,"显示台词",s.dialogue,()=>Change("dialogue",!s.dialogue));
            Item(items,"显示皇冠",s.crowns,()=>Change("crowns",!s.crowns));
            Item(items,"鼠标穿透",s.pass,()=>Change("pass",!s.pass));
            Item(items,"全屏自动隐藏",s.fullScreen,()=>Change("fullScreen",!s.fullScreen));
            Item(items,"暂停动画",s.paused,()=>Change("paused",!s.paused));
            Item(items,(hidden?"恢复显示":"暂时隐藏")+(hotkey?"    Ctrl+Alt+H":""),false,Toggle);
            Item(items,s.enabled?"关闭桌宠":"启用桌宠",false,delegate{hidden=false;Change("enabled",!s.enabled);});
            Item(items,"重新加载角色包",false,pets.Reload);
        }
        items.Add(new ToolStripSeparator());
        bool auto=false;
        using(var key=Registry.CurrentUser.OpenSubKey(Startup))if(key!=null)auto=key.GetValue(Command)!=null;
        Item(items,"开机自启动",auto,delegate{
            try{
                using(var key=Registry.CurrentUser.CreateSubKey(Startup)){
                    if(auto)key.DeleteValue(Command,false);
                    else key.SetValue(Command,"\""+Application.ExecutablePath+"\" --tray");
                }
            }catch(Exception){tray.ShowBalloonTip(3000,"伴工室","无法更改开机启动设置。",ToolTipIcon.Warning);}
        });
        Item(items,"退出伴工室",false,dashboard.Quit);
    }
    private void Stop(){
        if(stopped)return;
        stopped=true;cancel.Cancel();client.Dispose();
        tray.Visible=false;tray.Dispose();
    }
    protected override void Dispose(bool disposing){
        if(disposing){
            Stop();
            // FormClosing may run while Application.Exit enumerates open forms.
            // Release the other windows once the message loop has unwound.
            dismiss.Dispose();menu.Dispose();pets.Dispose();cancel.Dispose();dashboard.Dispose();
        }
        base.Dispose(disposing);
    }
}
