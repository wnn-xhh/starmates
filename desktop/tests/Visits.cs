using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Reflection;
using System.Web.Script.Serialization;

internal static class Visits {
    const BindingFlags NonPublic=BindingFlags.Instance|BindingFlags.NonPublic;
    static void Check(bool value,string label){if(!value)throw new Exception(label);}
    static object Read(object o,string key){return o.GetType().GetField(key,NonPublic).GetValue(o);}
    static void Set(object o,string key,object value){o.GetType().GetField(key,NonPublic).SetValue(o,value);}
    static void Layout(){
        var f=new OfficeFloor();
        var people=new List<Pet>();
        var rng=new Random(42);
        for(int n=1;n<=6;n++){
            people.Add(new Pet{id="pet"+n});
            foreach(string range in new[]{"fixed","taskbar","free"})foreach(int width in new[]{480,1024,1920}){
                var screen=new Rectangle(-width,-200,width,700);
                var anchor=new Point(-25,500);
                var pets=people.ToArray();
                f.Arrange(pets,screen,228,range,anchor);
                for(int j=0;j<50;j++){
                    var id=pets[j%n].id;
                    f.Move(id,new Point(rng.Next(-2*width,width),rng.Next(-300,800)),true);
                    var saved=f[id];Array.Reverse(pets);f.Arrange(pets,screen,228,range,anchor);
                    Check(f[id]==saved,"seat moved when SSE reordered");
                    foreach(var a in pets){
                        var box=new Rectangle(f[a.id],new Size(f.Cell,f.Cell*5/4));
                        Check(screen.Contains(box),"out of bounds");
                        if(range=="taskbar")Check(box.Bottom==screen.Bottom,"taskbar");
                        foreach(var b in pets)if(a!=b)Check(!box.Contains(f[b.id])&&!box.IntersectsWith(new Rectangle(f[b.id],box.Size)),"overlap");
                    }
                }
            }
        }
        var screens=new[]{new Rectangle(-2560,-300,2560,1400),new Rectangle(0,0,1366,728),
            new Rectangle(1920,-450,1080,1910),new Rectangle(0,0,800,560)};
        var monitor=new OfficeFloor();
        var group=people.ToArray();
        var pin=new Point(-2290,-122);
        monitor.Remember(group[0].id,pin);
        for(int pass=0;pass<120;pass++){
            var screen=screens[pass%screens.Length];
            monitor.Arrange(group,screen,new[]{175,262,350,87}[pass%4],"free",new Point(-16,1100));
            if(pass%4==0)Check(monitor[group[0].id]==pin,"lost manual placement on reconnect");
            var boxes=new List<Rectangle>();
            foreach(var p in group){
                var rect=new Rectangle(monitor[p.id],new Size(monitor.Cell,monitor.Cell*5/4));
                Check(screen.Contains(rect)&&!boxes.Exists(b=>b.IntersectsWith(rect)),"monitor change displaced a pet");
                boxes.Add(rect);
            }
        }
        Console.WriteLine("120 monitor changes, pin recovery and DPI layout OK");
        var room=new OfficeFloor();
        var pair=people.GetRange(0,2).ToArray();
        var screen2=new Rectangle(0,0,1400,700);
        var v=new Visit{from=pair[0].id,to=pair[1].id,lines=new[]{"one","two"}};
        room.Arrange(pair,screen2,180,"taskbar",new Point(1400,700));
        var start=room[v.from];var end=room[v.to];
        for(int ms=0;ms<=7600;ms+=40){
            var r=new Rendezvous(room,v,ms,false);
            Check(r.travel&&r.b.X-r.a.X>=180,"walk corridor");
            Check(r.Speech(v.from)==""||r.Speech(v.to)=="","overlapping lines");
            if(ms==0||ms>=7300)Check(r.a==start&&r.b==end,"home");
        }
        room.Arrange(pair,screen2,180,"fixed",new Point(1400,700));
        Check(!new Rendezvous(room,v,3000,false).travel,"fixed moved");
        room.Arrange(people.GetRange(0,3).ToArray(),screen2,180,"taskbar",new Point(1400,700));
        room.Move(v.from,new Point(520,0),true);room.Move(v.to,new Point(1120,0),true);
        room.Move(people[2].id,new Point(830,0),true);
        Check(!new Rendezvous(room,v,3400,false).travel,"crossed third person");
        var three=people.GetRange(0,3).ToArray();
        room.Clear();
        room.Arrange(new[]{three[0],three[2],three[1]},screen2,180,"free",new Point(1400,700));
        var third=new Rectangle(room[three[2].id],new Size(180,225));
        for(int ms=0;ms<=7600;ms+=20){
            var r=new Rendezvous(room,v,ms,false);
            Check(r.travel&&r.detour&&screen2.Contains(r.bounds),"detour bounds");
            foreach(var id in new[]{v.from,v.to}){
                var box=new Rectangle(Point.Round(r.At(id)),third.Size);
                Check(r.bounds.Contains(box)&&!box.IntersectsWith(third),"detour collision");
                if(ms==0||ms>=7300)Check(box.Location==room[id],"return");
            }
            if(ms==3600){
                room.Move(three[2].id,new Point(0,0),true);
                Check(!r.SameRoute(new Rendezvous(room,v,ms,false)),"changed route");
                room.Move(three[2].id,third.Location,true);
            }
        }
        room.Clear();
        room.Arrange(new[]{three[0],three[2],three[1]},new Rectangle(0,0,660,290),180,"free",new Point(660,290));
        Check(!new Rendezvous(room,v,3700,false).travel,"no headroom for detour");
        Console.WriteLine("2700 layouts, boundaries, stable seats, gesture timing and blocked paths OK");
    }
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern int GetGuiResources(IntPtr handle,int flag);
    static int Soak(PetWindow window,Scene[] scenes,int seconds){
        var floor=(OfficeFloor)Read(window,"demoFloor");
        var paint=typeof(PetWindow).GetMethod("PaintScene",NonPublic);
        var clock=System.Diagnostics.Stopwatch.StartNew();
        int rounds=0,frames=0,peak=0,initial=-1,detours=0;
        using(var process=System.Diagnostics.Process.GetCurrentProcess()){
            int next=0;
            while(clock.Elapsed.TotalSeconds<seconds||rounds<scenes.Length){
                var s=scenes[rounds%scenes.Length];var v=s.meeting;
                ((Characters)Read(window,"art")).RetireScenes(s.pets,true);
                floor.Clear();
                string mode=rounds%17==12?"fixed":rounds%7==3?"taskbar":"free";
                floor.Arrange(s.pets,new Rectangle(0,0,560,306),108,mode,new Point(560,306));
                s.settings.facilities=rounds%5!=3;
                Set(window,"scene",s);Set(window,"cell",floor.Cell);
                var start=new Rendezvous(floor,v,v.start,false);
                if(start.detour)detours++;
                using(var b=new Bitmap(start.bounds.Width,start.bounds.Height,PixelFormat.Format32bppPArgb)){
                    for(int t=0;t<7600;t+=rounds%11==1?40:205){
                        var play=new Rendezvous(floor,v,v.start+t,false);
                        Check(play.SameRoute(start),"unstable path");
                        Set(window,"show",play);Set(window,"frame",10000L+t);
                        paint.Invoke(window,new object[]{b,play.bounds,10000L+t,v.start+t,false,30});
                        frames++;
                    }
                }
                rounds++;
                if(rounds==scenes.Length||clock.Elapsed.TotalSeconds>=next){
                    process.Refresh();
                    int handles=GetGuiResources(process.Handle,0);peak=Math.Max(peak,handles);
                    if(rounds==scenes.Length)initial=handles;
                    if(initial>=0)Check(handles<=initial+40,"GDI growth");
                    Console.WriteLine("{0}s: {1} rounds {2} frames GDI {3} private {4} MiB",clock.ElapsedMilliseconds/1000,rounds,frames,handles,process.PrivateMemorySize64/1048576);
                    next=(int)clock.Elapsed.TotalSeconds+30;
                }
            }
        }
        Console.WriteLine("PASS {0}s, {1} rounds, {2} frames, {3} detours, peak sampled GDI {4}",clock.ElapsedMilliseconds/1000,rounds,frames,detours,peak);
        return 0;
    }
    static void CheckScale(PetWindow window, Scene[] fixtures){
        var cast=new Dictionary<string,Pet>();
        foreach(var scene in fixtures)foreach(var p in scene.pets)cast[p.id]=p;
        var floor=(OfficeFloor)Read(window,"demoFloor");
        var paint=typeof(PetWindow).GetMethod("PaintScene",NonPublic);
        var art=(Characters)Read(window,"art");
        var list=new List<Pet>(cast.Values);
        var s=new Scene{settings=fixtures[0].settings,demo="scale-test"};
        Set(window,"scene",s);
        foreach(int n in new[]{1,2,4,6}){
            s.pets=list.GetRange(0,n).ToArray();
            foreach(var p in s.pets){
                p.status=p.phase="work";p.line=p.action="";
                p.count=p.active=p.level=4;p.finished=p.leave=p.changed=0;
            }
            foreach(int size in new[]{50,100,150}){
                s.settings.size=size;
                int width=175*size/100;
                floor.Arrange(s.pets,new Rectangle(-1920,-200,1920,1080),width,"taskbar",new Point(0,880));
                Set(window,"cell",floor.Cell);
                using(var b=new Bitmap(floor.Bounds.Width,floor.Bounds.Height,PixelFormat.Format32bppPArgb)){
                    foreach(long t in new[]{10000L,10250L,10283L}){
                        Set(window,"frame",t);
                        paint.Invoke(window,new object[]{b,floor.Bounds,t,t,false,30});
                        foreach(var p in s.pets){
                            var point=floor[p.id];
                            int x=point.X-floor.Bounds.Left+width/2;
                            int y=point.Y-floor.Bounds.Top;
                            Check(b.GetPixel(x,y+width).A>80&&b.GetPixel(x,y+width*3/5).A>80,"invisible head or desk "+p.id+" "+size);
                        }
                    }
                }
            }
        }
        art.Reset();
        Console.WriteLine("1/2/4/6 actors at 50/100/150 percent, negative screen coordinates and cached poses OK");
    }
    // Offscreen real renderer, fixed timestamps, no tray, compositor or live collector.
    static int Benchmark(PetWindow window, Scene[] scenes){
        var cast=new Dictionary<string,Pet>();
        foreach(var scene in scenes)foreach(var p in scene.pets)cast[p.id]=p;
        var all=new List<Pet>(cast.Values);
        all.Sort((a,b)=>string.CompareOrdinal(a.id,b.id));
        Check(all.Count==11,"missing benchmark actors");
        var floor=(OfficeFloor)Read(window,"demoFloor");
        var paint=typeof(PetWindow).GetMethod("PaintScene",NonPublic);
        var s=scenes[0];s.meeting=null;s.demo="work";s.settings.mode="normal";
        Set(window,"scene",s);
        using(var proc=System.Diagnostics.Process.GetCurrentProcess()){
            foreach(int n in new[]{1,2,4,6,5}){
                s.pets=all.GetRange(n==5?6:0,n).ToArray();
                foreach(var p in s.pets){
                    p.status=p.phase="work";p.action=p.line="";
                    p.changed=p.finished=p.leave=0;p.active=p.level=p.count=4;
                }
                ((Characters)Read(window,"art")).RetireScenes(s.pets,false);
                floor.Clear();floor.Arrange(s.pets,new Rectangle(0,0,1920,1080),175,"taskbar",new Point(1920,1080));
                Set(window,"cell",floor.Cell);
                using(var b=new Bitmap(floor.Bounds.Width,floor.Bounds.Height,PixelFormat.Format32bppPArgb)){
                    var times=new List<double>();
                    var timer=new System.Diagnostics.Stopwatch();
                    var cpu=proc.TotalProcessorTime;
                    for(int i=0;i<240;i++){
                        long t=10000L+i*33;
                        if(i==60)cpu=proc.TotalProcessorTime;
                        if(i==220)foreach(var p in s.pets){p.finished=t;p.leave=t+5000;p.active=0;p.phase="finishing";p.status="idle";}
                        Set(window,"frame",t);
                        timer.Restart();
                        paint.Invoke(window,new object[]{b,floor.Bounds,t,t,false,30});
                        timer.Stop();
                        if(i==59)b.Save(Path.Combine(".build","visits","workers-"+n+".png"),ImageFormat.Png);
                        if(i>=60&&i<220)times.Add(timer.Elapsed.TotalMilliseconds);
                        if(i==219){
                            times.Sort();
                            Console.WriteLine("{0} workers p50={1:F2} p95={2:F2} cpu={3:F2} ms/frame",n,times[80],times[151],(proc.TotalProcessorTime-cpu).TotalMilliseconds/160);
                        }
                    }
                }
                proc.Refresh();
                Console.WriteLine("after finish: {0} MiB private, GDI {1}",proc.PrivateMemorySize64/1048576,GetGuiResources(proc.Handle,0));
            }
        }
        var art=(Characters)Read(window,"art");
        art.RetireScenes(new Pet[0],false);
        Check(((System.Collections.IDictionary)Read(art,"layers")).Count==0,"stale workstation cache");
        foreach(var key in ((Dictionary<string,Bitmap>)Read(art,"shiftArt")).Keys)
            Check(!key.StartsWith("keys-"),"stale finish sheet");
        return 0;
    }
    [STAThread] static int Main(string[] args){
        Layout();
        var scenes=new JavaScriptSerializer().Deserialize<Scene[]>(File.ReadAllText(args[0]));
        string dir=args[2];
        Directory.CreateDirectory(dir);
        bool movie=args.Length>3;
        using(var window=new PetWindow(delegate{},delegate{})){
            var art=Read(window,"art");
            Set(art,"root",Path.GetFullPath(args[1]));Set(art,"deskFile",Path.GetFullPath("public/workstations.png"));
            if(args.Length>3&&args[3]=="benchmark")return Benchmark(window,new JavaScriptSerializer().Deserialize<Scene[]>(File.ReadAllText(Path.Combine(dir,"paired.json"))));
            if(args.Length>4&&args[3]=="soak")return Soak(window,new JavaScriptSerializer().Deserialize<Scene[]>(File.ReadAllText(Path.Combine(dir,"all.json"))),Int32.Parse(args[4]));
            CheckScale(window,new JavaScriptSerializer().Deserialize<Scene[]>(File.ReadAllText(Path.Combine(dir,"paired.json"))));
            var floor=(OfficeFloor)Read(window,"demoFloor");
            var paint=typeof(PetWindow).GetMethod("PaintScene",NonPublic);
            var labels=new[]{"茶歇时间","交接文件","分享点心","并肩讨论","核对打印稿","击掌庆祝"};
            var painter=(Characters)art;
            foreach(var s in scenes){
                var v=s.meeting;
                floor.Clear();
                floor.Arrange(s.pets,new Rectangle(0,0,520,214),170,"taskbar",new Point(520,214));
                var start=new Rendezvous(floor,v,v.start+1880,false);
                var end=new Rendezvous(floor,v,v.start+5719,false);
                Check(painter.PrepareDuet(start),"missing illustrated pair "+v.kind);
                Check(start.Cel()==0&&end.Cel()==v.duet.times.Length-1,"cel endpoints");
                for(int n=0;n<v.duet.times.Length;n++){
                    var at=new Rendezvous(floor,v,v.start+v.duet.times[n],false);
                    Check(at.Cel()==n,"exposure "+n);
                }
                if(v.kind=="handoff"){
                    v.duet.reverse=true;
                    Check(start.Cel()==v.duet.times.Length-1&&end.Cel()==0,"reverse grip");
                    v.duet.reverse=false;
                }
                Check(!painter.PrepareDuet(new Rendezvous(floor,v,v.start+3500,true)),"fixed desk");
            }
            Console.WriteLine("Six illustrated meetings, all cel boundaries, reverse transfer and fixed fallback OK");
            var partnerScenes=new JavaScriptSerializer().Deserialize<Scene[]>(File.ReadAllText(Path.Combine(dir,"paired.json")));
            Check(partnerScenes.Length==110,"expected 55 couples in both directions");
            foreach(var s in partnerScenes){
                var v=s.meeting;
                floor.Clear();
                floor.Arrange(s.pets,new Rectangle(0,0,520,214),170,"taskbar",new Point(520,214));
                var r=new Rendezvous(floor,v,v.start+3500,false);
                Check(v.duet.pair>0&&painter.PrepareDuet(r),"missing partner art "+v.duet.pair);
                r.illustrated=true;
                Check(r.OnCel&&v.duet.times.Length==12,"twelve partner poses");
                for(int i=0;i<v.duet.times.Length;i++){
                    var cel=new Rendezvous(floor,v,v.start+v.duet.times[i],false);
                    cel.illustrated=true;
                    Check(cel.OnCel&&cel.Cel()==i,"partner exposure "+v.duet.pair+" / "+i);
                }
                foreach(int t in new[]{v.duet.times[0]-1,v.duet.until}){
                    var outside=new Rendezvous(floor,v,v.start+t,false);
                    outside.illustrated=true;
                    Check(!outside.OnCel,"solo transition");
                }
                Set(window,"scene",s);Set(window,"show",r);Set(window,"cell",floor.Cell);Set(window,"frame",10000L);
                using(var b=new Bitmap(r.bounds.Width,r.bounds.Height,PixelFormat.Format32bppPArgb))
                    paint.Invoke(window,new object[]{b,r.bounds,10000L,v.start+3500,false,30});
            }
            Console.WriteLine("110 partner previews rendered OK");
            if(Environment.GetEnvironmentVariable("STARMATES_TEST_PARTNERS")=="1"){
                foreach(var scene in new[]{"join","help","handoff","farewell","celebrate","bond-snack","bond-help","bond-celebrate"}){
                    var file=Path.Combine(dir,"partners-"+scene+".json");
                    var shows=new JavaScriptSerializer().Deserialize<Scene[]>(File.ReadAllText(file));
                    Check(shows.Length==110,scene+" directions");
                    for(int i=0;i<shows.Length;i++){
                        var s=shows[i];var v=s.meeting;
                        floor.Clear();
                        floor.Arrange(s.pets,new Rectangle(0,0,520,214),170,"taskbar",new Point(520,214));
                        Set(window,"scene",s);Set(window,"cell",floor.Cell);
                        foreach(int t in new[]{2100,3760,5200}){
                            var r=new Rendezvous(floor,v,v.start+t,false);
                            Check(r.travel&&r.meeting,"meeting "+scene);
                            string who=t<3520?v.from:v.to;
                            Check(r.Speech(who)==v.lines[t<3520?0:1],"speaker "+scene);
                            Check(r.Speech(who==v.from?v.to:v.from)=="","overlap "+scene);
                            Set(window,"show",r);Set(window,"frame",10000L+t);
                            using(var b=new Bitmap(r.bounds.Width,r.bounds.Height,PixelFormat.Format32bppPArgb))
                                paint.Invoke(window,new object[]{b,r.bounds,10000L+t,v.start+t,false,30});
                        }
                    }
                    Console.WriteLine("110 "+scene+" scenes rendered, both directions OK");
                }
            }
            int page=args.Length>4&&args[3]=="page"?Int32.Parse(args[4]):0;
            bool crowd=page==3;
            if(page>0){
                var extra=new JavaScriptSerializer().Deserialize<Scene[]>(File.ReadAllText(Path.Combine(dir,"others.json")));
                scenes=new List<Scene>(extra).GetRange((page-1)*6-(page>3?4:0),crowd?2:6).ToArray();
                labels=page==1?new[]{"实习生 → GLM","Grok → Claude","Qwen → DeepSeek","GPT × Gemini","MiniMax × Kimi","豆包 × 实习生"}:
                    page==2?new[]{"茶歇时间","分享点心","并肩讨论","核对打印稿","交接文件","击掌庆祝"}:new[]{"绕行交接","绕行击掌"};
                if(page>=4)labels=Array.ConvertAll(scenes,s=>s.pets[0].name+"  →  "+s.pets[1].name);
                if(page==7)labels=new[]{"宿命对手  ·  GPT × Claude","海洋与星空  ·  Gemini × DeepSeek","吐槽热线  ·  Grok × 豆包","月下诗友  ·  Qwen × Kimi","第一次打板  ·  MiniMax × 实习生","校对搭档  ·  GLM × Claude"};
                if(page==8)labels=new[]{"打招呼","搭档日常","搭把手","接力","道别","庆祝"};
                if(page==9)labels=new[]{"欢喜冤家  ·  Gemini × Grok","扇底藏猫  ·  Qwen × Gemini","下午茶片场  ·  Claude × MiniMax","潮汐观测员  ·  DeepSeek × Kimi","金榜题名  ·  GPT × Qwen","第一次打板  ·  MiniMax × 实习生"};
                if(page==10)labels=new[]{"打招呼  ·  Grok × GPT","搭档日常  ·  Gemini × Qwen","搭把手  ·  豆包 × DeepSeek","接力  ·  Qwen × MiniMax","道别  ·  Kimi × 豆包","庆祝  ·  实习生 × MiniMax"};
                dir=Path.Combine(dir,"page"+page);
                Directory.CreateDirectory(dir);
                movie=args.Length>5;
            }
            bool detail=page>=4;
            using(var output=new Bitmap(detail?1384:1120,detail?1080:crowd?370:900))
            using(var g=Graphics.FromImage(output))
            using(var font=new Font("Microsoft YaHei UI",17,FontStyle.Bold,GraphicsUnit.Pixel))
            using(var brush=new SolidBrush(Color.FromArgb(76,68,133))){
                int[] samples={1210,2050,2800,3210,3650,4110,5130};
                for(int k=0;k<(movie?200:page>0?samples.Length:1);k++){
                    int t=movie?k*40:page>0?samples[k]:3800;
                    g.Clear(Color.FromArgb(239,238,252));
                    g.SmoothingMode=SmoothingMode.AntiAlias;
                    for(int i=0;i<scenes.Length;i++){
                        var s=scenes[i];var v=s.meeting;
                        floor.Clear();
                        if(detail)floor.Arrange(s.pets,new Rectangle(0,0,660,278),222,"taskbar",new Point(660,278));
                        else if(crowd)floor.Arrange(s.pets,new Rectangle(0,0,520,304),118,"free",new Point(520,304));
                        else floor.Arrange(s.pets,new Rectangle(0,0,520,214),170,"taskbar",new Point(520,214));
                        var play=new Rendezvous(floor,v,v.start+t,false);
                        Check(play.travel,"unexpected fallback "+v.kind);
                        Set(window,"scene",s);Set(window,"show",t<7600?play:null);Set(window,"cell",floor.Cell);Set(window,"frame",10000L+t);
                        var bounds=play.bounds;
                        using(var b=new Bitmap(bounds.Width,bounds.Height,PixelFormat.Format32bppPArgb)){
                            paint.Invoke(window,new object[]{b,bounds,10000L+t,v.start+t,false,30});
                            int x=i%2*(detail?684:552)+12,y=i/2*(detail?356:296)+10;
                            using(var panel=Characters.Round(x,y,detail?676:544,detail?346:crowd?350:286,20))g.FillPath(Brushes.White,panel);
                            g.DrawString(labels[i],font,brush,x+20,y+13);
                            g.DrawImageUnscaled(b,x+((detail?676:544)-b.Width)/2,crowd?y+342-b.Height:y+52);
                        }
                    }
                    if(!movie&&page>0)output.Save(Path.Combine(dir,t+".png"),ImageFormat.Png);
                    if(t==3800)output.Save(Path.Combine(dir,"visits.png"),ImageFormat.Png);
                    if(movie)output.Save(Path.Combine(dir,k.ToString("D3")+".png"),ImageFormat.Png);
                    if(k%50==0)Console.WriteLine("Visit preview "+k);
                }
            }
            window.MenuOpen(true);
            Check(Read(window,"show")==null,"menu did not interrupt");
            Check((long)Read(window,"cancelledThrough")==scenes[scenes.Length-1].meeting.start,"resuming stale visit");
        }
        return 0;
    }
}
