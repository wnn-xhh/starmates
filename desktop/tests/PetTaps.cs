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
    public event Action<bool> PowerChanged;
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
    static void TestMissingArt(){
        var art=new Characters();
        var root=Path.GetFullPath(".build/missing-art-test");
        Directory.CreateDirectory(root);
        var file=Path.Combine(root,"bad.png");
        File.WriteAllText(file,"partial png");
        typeof(Characters).GetField("root",Private).SetValue(art,root);
        typeof(Characters).GetField("deskFile",Private).SetValue(art,file);
        var p=new Pet{id="gpt",name="GPT",color="#6B55AA",status="work",phase="work",active=1,count=1,level=1};
        using(var b=new Bitmap(200,250))
        using(var g=Graphics.FromImage(b)){
            art.Draw(g,p,"",false,1100);
            Check(b.GetPixel(100,105).A>80&&b.GetPixel(100,205).A>80,"missing pack fallback");
        }
        art.Reset();
        Console.WriteLine("Missing character pack and damaged desk fallback OK");
    }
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
    static void TestDesks(Characters art,Pet[] pets,string file){
        var colors=new HashSet<int>();
        using(var preview=new Bitmap(4*260,3*244))
        using(var canvas=Graphics.FromImage(preview))
        using(var frame=new Bitmap(200,250))
        using(var g=Graphics.FromImage(frame)){
            canvas.Clear(Color.FromArgb(245,245,255));
            g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
            for(int i=0;i<pets.Length;i++){
                var p=pets[i];
                foreach(string status in new[]{"idle","wait","work","busy","start"}){
                    p.count=status=="idle"?0:status=="busy"?4:1;
                    p.status=p.count==0?"idle":status=="wait"?"wait":"work";
                    g.Clear(Color.Transparent);
                    art.Draw(g,p,status=="busy"||status=="start"?status:"",false,1050);
                    Check((frame.GetPixel(40,208).A>128)==(p.count!=0),"desk visibility "+p.id+" "+status);
                    if(status!="work")continue;
                    Check(colors.Add(frame.GetPixel(56,202).ToArgb()),"repeated desk "+p.id);
                    int offset=i/4==pets.Length/4?(4-pets.Length%4)*130:0;
                    int x=i%4*260+offset,y=i/4*244;
                    canvas.DrawImageUnscaled(frame,x+30,y-37);
                    using(var f=new Font("Microsoft YaHei UI",12,FontStyle.Bold))
                    using(var fmt=new StringFormat{Alignment=StringAlignment.Center})
                        canvas.DrawString(p.name,f,Brushes.MidnightBlue,new RectangleF(x,y+196,260,36),fmt);
                }
                p.status="idle";p.count=0;
            }
            preview.Save(file,System.Drawing.Imaging.ImageFormat.Png);
        }
        Console.WriteLine("Verified unique workstations: "+colors.Count);
    }
    static int[] Sample(DeskHelpers h,string id,int level,long ms,bool active){
        using(var frame=new Bitmap(200,250))
        using(var g=Graphics.FromImage(frame)){
            g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            h.Front(g,id,level,ms,active);
            var pixels=new int[frame.Width*frame.Height];
            int area=0;
            for(int y=0;y<frame.Height;y++)for(int x=0;x<frame.Width;x++){
                var c=frame.GetPixel(x,y);
                if(c.A<40)continue;
                Check(y>=150&&y<228&&x>0&&x<199,"helper crossed cell or badge "+id);
                pixels[y*frame.Width+x]=c.ToArgb();
                area++;
            }
            Check(area>250,"missing helper "+id);
            return pixels;
        }
    }
    static void TestShift(Characters art,Pet[] pets){
        var images=(Dictionary<string,Bitmap>)Field(art,"shiftArt");
        var resting=(Dictionary<string,Bitmap>)Field(art,"resting");
        using(var frame=new Bitmap(200,250))
        using(var g=Graphics.FromImage(frame)){
            foreach(var p in pets){
                p.status="work";p.phase="work";p.action="";
                long now=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                for(int level=1;level<=4;level++){
                    p.count=p.active=p.level=level;p.item=(level-1)%3;p.changed=now-500;
                    g.Clear(Color.Transparent);
                    Check(art.Draw(g,p,"",false,500),p.id+" live tier");
                    Check(frame.GetPixel(100,205).A>80,p.id+" invisible desk");
                }
                p.count=p.active=0;p.status="idle";p.leave=now+20000;
                foreach(int t in new[]{250,1250,2100,2950}){
                    p.finished=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()-t;
                    p.phase=t<4400?"finishing":"rest";
                    g.Clear(Color.Transparent);
                    Check(art.Draw(g,p,t<3500?"done":"",false,t),p.id+" finish");
                    Check(frame.GetPixel(100,205).A>80,p.id+" missing rest desk");
                }
                Bitmap sheet;
                Check(images.TryGetValue("keys-"+p.id,out sheet)&&sheet!=null&&sheet.Width==1536&&sheet.Height==1024,
                    "missing 3x2 finish sheet: "+p.id);
                for(int cell=0;cell<6;cell++){
                    int x=(cell%3)*512,y=(cell/3)*512;
                    Check(sheet.GetPixel(x,y).A<20&&sheet.GetPixel(x+256,y+228).A>100,
                        "invalid transparent cel "+cell+" for "+p.id);
                }
                p.phase="rest";p.finished=now-4800;
                for(int t=0;t<500;t+=200){
                    g.Clear(Color.Transparent);
                    Check(art.Draw(g,p,"",false,4800+t,"normal",null,null,now+t),p.id+" rest");
                    Check(frame.GetPixel(100,205).A>80,p.id+" missing rest desk");
                    Check(!images.ContainsKey("keys-"+p.id)&&resting[p.id].Width==512,p.id+" rest retained full atlas");
                }
                p.level=p.item=0;p.phase=null;p.changed=p.finished=p.leave=0;
                art.RetireScenes(pets,false);
                Check(resting.Count==0,"retained old rest cel");
            }
            foreach(var pair in images)Check(pair.Value!=null,"bad artwork "+pair.Key);
            for(int i=0;i<4;i++)Check(images.ContainsKey("props-"+i),"missing props "+i);
            Console.WriteLine("Verified live tiers, 11 finishing sequences, rest and artwork");
        }
    }
    static void TestHelpers(Pet[] pets){
        using(var h=new DeskHelpers()){
            foreach(var p in pets){
                string id=p.id;
                Check(DeskHelpers.Supports(id),"unmapped companion "+id);
                for(int level=1;level<=4;level++){
                    h.Prepare("public",id,level);
                    var first=Sample(h,id,level,0,true);
                    Check(!System.Linq.Enumerable.SequenceEqual(first,Sample(h,id,level,205,true)),"frozen "+id);
                    Check(System.Linq.Enumerable.SequenceEqual(first,Sample(h,id,level,6000,true)),"loop "+id);
                    Check(System.Linq.Enumerable.SequenceEqual(Sample(h,id,level,0,false),Sample(h,id,level,205,false)),"rest "+id);
                }
            }
            foreach(var p in pets)for(int t=0;t<6000;t+=125)Sample(h,p.id,1,t,true);
        }
        Console.WriteLine(pets.Length+" helpers x 4 levels, loop, rest and patrol bounds OK");
    }
    [STAThread] static int Main(string[] args){
        try{
            var pets=new JavaScriptSerializer().Deserialize<Pet[]>(File.ReadAllText(args[0]));
            TestMissingArt();
            TestHelpers(pets);
            int opened=0;
            using(var window=new PetWindow(delegate{},delegate{opened++;})){
                var art=(Characters)Field(window,"art");
                typeof(Characters).GetField("root",Private).SetValue(art,Path.GetFullPath(args[1]));
                typeof(Characters).GetField("deskFile",Private).SetValue(art,Path.GetFullPath("public/workstations.png"));
                TestDesks(art,pets,".build/workstations.png");
                TestShift(art,pets);
                TestClips(art,pets);
                var a=Array.Find(pets,p=>p.id=="deepseek");
                var b=Array.Find(pets,p=>p.id=="claude");
                b.status="work";b.count=2;
                Check(PetWindow.BadgeText(a,new PetConfig().showNames,0)==a.name,"name shown by default");
                Check(PetWindow.BadgeText(a,false,0)=="","no idle nameplate");
                Check(PetWindow.BadgeText(b,false,0)=="×2","keep task count");
                Check(PetWindow.BadgeText(new Pet{active=1,waiting=2},false,3)=="×1 等待 2  +3","keep wait and overflow counts");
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
                Check(Field(window,"surface")==null&&!((Timer)Field(window,"clock")).Enabled,"hidden buffer or animation timer");
                foreach(int size in new[]{50,100,150}){
                    scene.settings.size=size;
                    scene.settings.paused=true;
                    window.UpdateScene(scene,false);
                    Check(window.Visible&&!((Timer)Field(window,"clock")).Enabled,"pause");
                    Check(Surface(window).Width>0,"missing scaled surface");
                    scene.settings.paused=false;
                    window.UpdateScene(scene,false);
                    Check(((Timer)Field(window,"clock")).Enabled,"resume");
                    window.Disconnect();
                    Check(!window.Visible&&Field(window,"surface")==null&&!((Timer)Field(window,"poll")).Enabled,"disconnect");
                }
                scene.meeting=new Visit{from=a.id,to=b.id};
                window.UpdateScene(scene,false);
                Check(scene.meeting==null&&window.Visible,"stale visit on reconnect");
                typeof(PetWindow).GetField("full",Private).SetValue(window,true);
                window.RefreshVisibility(false);
                Check(!window.Visible&&Field(window,"surface")==null&&((Timer)Field(window,"poll")).Enabled,"full screen suspension");
                scene.settings.fullScreen=false;
                typeof(PetWindow).GetMethod("CheckDisplay",Private).Invoke(window,null);
                Check(window.Visible&&((Timer)Field(window,"clock")).Enabled,"full screen resume");
                window.UpdateScene(new Scene{settings=scene.settings,pets=new Pet[0]},false);
                Check(!window.Visible,"empty scene");
                Check(PetWindow.FrameInterval(scene.settings,false,30)==30,"normal cadence");
                scene.settings.powerSave=true;
                Check(PetWindow.FrameInterval(scene.settings,false,30)==60&&PetWindow.FrameInterval(scene.settings,true,30)==33&&
                    PetWindow.FrameInterval(scene.settings,false,5)==200,"energy saving");
                Console.WriteLine("Pause, scale, disconnect, empty and outdated scenes, power saving OK");
                Console.WriteLine("Native clicks, double click, drag, reorder, expiry and visibility OK");
            }
            return 0;
        }catch(Exception ex){Console.Error.WriteLine(ex);return 1;}
    }
}
