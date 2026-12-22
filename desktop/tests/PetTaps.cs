// Compile with PetWindow, Characters and Tray. No collector, hotkey or tray icon.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using System.Web.Script.Serialization;

internal class DashboardWindow : Form {
    public event Action<Uri> Started;
    public event Action ToggleHidden,ExitRequested;
    public bool BindShortcut(){return false;}
    public void Quit(){}
    public void Present(string page){}
}
internal static class PetTaps {
    const BindingFlags Private=BindingFlags.NonPublic|BindingFlags.Instance;
    static void Check(bool ok,string what){if(!ok)throw new Exception(what);}
    static object Field(object target,string name){return target.GetType().GetField(name,Private).GetValue(target);}
    static void Mouse(PetWindow pet,string kind,int x,int clicks){
        var args=new MouseEventArgs(MouseButtons.Left,clicks,x,110,0);
        typeof(Control).GetMethod("OnMouse"+kind,Private).Invoke(pet,new object[]{args});
    }
    static void Click(PetWindow pet,int x,int clicks=1){
        Mouse(pet,"Down",x,clicks);Mouse(pet,"Up",x,clicks);
    }
    static Bitmap Surface(PetWindow pet){return (Bitmap)Field(Field(pet,"surface"),"bitmap");}
    static void TestClips(Characters art,Pet[] pets){
        using(var b=new Bitmap(200,250))
        using(var g=Graphics.FromImage(b)){
            foreach(var p in pets){
                string last=null;
                Check(p.tapLines.Length==9,"line count");
                for(int round=0;round<3;round++){
                    var seen=new HashSet<string>();
                    for(int i=0;i<9;i++){
                        var tap=art.BeginTap(p,1000);
                        Check(seen.Add(tap.key)&&last!=tap.key,"repeat "+p.id);
                        last=tap.key;
                        int index=int.Parse(tap.key.Substring(5))-1;
                        Check(tap.line==p.tapLines[index]&&tap.until>=4200,"line or duration");
                        if(round!=0)continue;
                        // A task update must not restart a manual reaction.
                        for(long ms=tap.start;ms<tap.start+1300;ms+=100){
                            p.serial++;
                            Check(art.Draw(g,p,"tap",false,ms,"normal",null,tap),p.id+" "+tap.key);
                        }
                    }
                }
            }
        }
        Console.WriteLine("Verified clip rendering and 3 rounds per member: "+pets.Length);
    }
    [STAThread] static int Main(string[] args){
        try{
            var pets=new JavaScriptSerializer().Deserialize<Pet[]>(File.ReadAllText(args[0]));
            int opened=0;
            using(var window=new PetWindow(delegate{},delegate{opened++;})){
                var art=(Characters)Field(window,"art");
                typeof(Characters).GetField("root",Private).SetValue(art,Path.GetFullPath(args[1]));
                TestClips(art,pets);
                var a=Array.Find(pets,p=>p.id=="deepseek");
                var b=Array.Find(pets,p=>p.id=="claude");
                b.status="work";b.count=2;
                var scene=new Scene{settings=new PetConfig{size=100,opacity=100,area="fixed",enabled=true,
                    dialogue=true,mode="normal"},pets=new[]{a,b}};
                window.UpdateScene(scene,false);
                int x=window.Width/4;
                var taps=(Dictionary<string,Characters.Tap>)Field(window,"taps");
                Click(window,x);Click(window,x,2);
                Check(opened==1&&taps.Count==0&&Field(window,"pendingId")==null,"double click");
                Click(window,x);Click(window,3*x);
                Check(taps.ContainsKey(a.id),"earlier click lost");
                scene.pets=new[]{b,a};
                window.UpdateScene(scene,false);
                var wait=System.Diagnostics.Stopwatch.StartNew();
                while(taps.Count<2&&wait.ElapsedMilliseconds<SystemInformation.DoubleClickTime+800){
                    Application.DoEvents();System.Threading.Thread.Sleep(10);
                }
                Check(taps.Count==2,"single click timer and reordered scene");
                var first=taps[a.id];var second=taps[b.id];
                typeof(PetWindow).GetField("hovered",Private).SetValue(window,0);
                typeof(PetWindow).GetField("hoverAt",Private).SetValue(window,-1000L);
                b.serial++;window.UpdateScene(scene,false);
                Check(taps[a.id]==first&&taps[b.id]==second,"scene refresh");
                Console.WriteLine(second.line+" / "+first.line);
                Surface(window).Save(args[2],System.Drawing.Imaging.ImageFormat.Png);
                scene.settings.dialogue=false;
                window.UpdateScene(scene,false);
                Check(Surface(window).GetPixel(x,20).A==0&&taps.Count==2,"dialogue disabled");
                scene.pets=new[]{a};window.UpdateScene(scene,false);
                Check(taps.Count==1&&taps.ContainsKey(a.id),"member removed");
                first.until=0;window.UpdateScene(scene,false);
                Check(taps.Count==0,"return to idle");
                Click(window,x);window.RefreshVisibility(true);
                Check(Field(window,"pendingId")==null,"hidden during click");
                window.RefreshVisibility(false);
                Mouse(window,"Down",x,1);
                typeof(PetWindow).GetField("down",Private).SetValue(window,new Point(Cursor.Position.X+30,Cursor.Position.Y));
                Mouse(window,"Move",x,0);
                Check((bool)Field(window,"dragging")&&Field(window,"pendingId")==null&&taps.Count==0,"drag");
                // Hide before releasing so the test never writes the real saved desktop position.
                window.RefreshVisibility(true);
                Mouse(window,"Up",x,1);
                Console.WriteLine("Native clicks, double click, drag, reorder, expiry and visibility OK");
            }
            return 0;
        }catch(Exception ex){Console.Error.WriteLine(ex);return 1;}
    }
}
