using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.IO;
using System.Collections.Generic;

// Keep subpixel travel between timer ticks. A repeated paint at the same time
// must not advance the pet. The source gait has four poses, facing right.
internal sealed class PetWalk {
    internal int Direction {get;private set;}
    internal double Phase {get;private set;}
    internal float Lift {get{return (float)(2.0*(1-Math.Cos(Phase*Math.PI)));}}
    private long previous=-1;
    private double dx,dy;
    public PetWalk(){Direction=-1;}
    internal void Reverse(){Direction=-Direction;}
    internal void Stop(){previous=-1;dx=dy=Phase=0;}
    internal Point Advance(Rectangle bounds,Rectangle work,int cell,long now,bool free){
        double dt=previous<0?0:Math.Max(0,Math.Min(64,now-previous))/1000.0;
        previous=now;
        int min=work.Left,max=Math.Max(min,work.Right-bounds.Width);
        if(bounds.Left<=min)Direction=1;
        else if(bounds.Left>=max)Direction=-1;
        double origin=bounds.Left+dx;
        double x=Math.Max(min,Math.Min(max,origin+Direction*dt*60*cell/175.0));
        // At default scale each pose advances 5.6 px. Even poses are foot strikes.
        Phase+=Math.Abs(x-origin)/(cell*0.032);
        int left=(int)Math.Round(x);
        dx=x-left;
        if((left==min&&Direction<0)||(left==max&&Direction>0))dx=0;
        double y=bounds.Top;
        if(free)y+=dy+dt*26*cell/175.0*Math.Sin(now/950.0);
        y=Math.Max(work.Top,Math.Min(work.Bottom-bounds.Height,y));
        int top=(int)Math.Round(y);
        dy=y-top;
        return new Point(left,top);
    }
}

internal sealed class PetWindow : Form {
    [StructLayout(LayoutKind.Sequential,Pack=1)]
    private struct Blend { public byte op, flags, alpha, format; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Rect { public int left,top,right,bottom; }
    [DllImport("user32.dll")] static extern bool UpdateLayeredWindow(IntPtr win, IntPtr screen, ref Point pos, ref Size size, IntPtr dc, ref Point source, uint key, ref Blend blend, uint flags);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc,IntPtr obj);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr obj);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
    [StructLayout(LayoutKind.Sequential)]
    private struct BitmapHeader {
        public int size,width,height;
        public ushort planes,bits;
        public int compression,imageBytes,xppm,yppm,colors,important;
    }
    [DllImport("gdi32.dll",SetLastError=true)]
    private static extern IntPtr CreateDIBSection(IntPtr dc,ref BitmapHeader info,uint usage,out IntPtr pixels,IntPtr section,uint offset);
    // Share one premultiplied BGRA buffer with the layered window until its size changes.
    private sealed class Surface : IDisposable {
        internal readonly IntPtr dc;
        internal readonly Bitmap bitmap;
        private readonly IntPtr dib,old;
        internal Surface(Size size){
            var header=new BitmapHeader{size=Marshal.SizeOf(typeof(BitmapHeader)),width=size.Width,
                height=-size.Height,planes=1,bits=32};
            IntPtr pixels;
            dc=CreateCompatibleDC(IntPtr.Zero);
            if(dc==IntPtr.Zero)throw new System.ComponentModel.Win32Exception();
            try{
                dib=CreateDIBSection(dc,ref header,0,out pixels,IntPtr.Zero,0);
                if(dib==IntPtr.Zero)throw new System.ComponentModel.Win32Exception();
                old=SelectObject(dc,dib);
                if(old==IntPtr.Zero)throw new System.ComponentModel.Win32Exception();
                bitmap=new Bitmap(size.Width,size.Height,4*size.Width,PixelFormat.Format32bppPArgb,pixels);
            }catch{Dispose();throw;}
        }
        public void Dispose(){
            if(bitmap!=null)bitmap.Dispose();
            if(old!=IntPtr.Zero)SelectObject(dc,old);
            if(dib!=IntPtr.Zero)DeleteObject(dib);
            DeleteDC(dc);
        }
    }
    private Surface surface;
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr win,out Rect rect);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr win);
    private readonly Timer clock=new Timer(), poll=new Timer{Interval=1500}, click=new Timer{Interval=SystemInformation.DoubleClickTime};
    private readonly Action rightClick, open;
    private readonly Characters art=new Characters();
    private Scene scene;
    private bool manual,full,pass,dragging,pressed;
    private Point down,origin;
    private int hovered=-1,cell,packsVersion;
    private string pressedId,pendingId;
    private readonly Dictionary<string,Characters.Tap> taps=new Dictionary<string,Characters.Tap>();
    private readonly PetWalk gait=new PetWalk();
    private long hoverAt,landUntil,moveUntil,nextMove,frame,entered;
    private string area;
    private readonly System.Diagnostics.Stopwatch elapsed=System.Diagnostics.Stopwatch.StartNew();
    private static readonly string positionFile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        File.Exists(Path.Combine(Application.StartupPath,"preview.flag"))?"StarMates-Preview":"StarMates","position.txt");
    public Screen Display {get{return Screen.FromControl(this);}}
    private bool displayPending;
    protected override bool ShowWithoutActivation {get{return true;}}
    protected override CreateParams CreateParams {
        get{var c=base.CreateParams;c.ExStyle|=0x08080080|(pass?0x20:0);return c;}
    }
    protected override void WndProc(ref Message m){
        if(m.Msg==0x21){m.Result=new IntPtr(3);return;}
        base.WndProc(ref m);
        // Wait for WinForms to refresh its screen list. A lost monitor can also
        // leave us dragging with no corresponding mouse-up.
        if((m.Msg==0x007e||m.Msg==0x02e0)&&!displayPending&&IsHandleCreated&&scene!=null){
            displayPending=true;
            BeginInvoke(new Action(delegate{
                displayPending=false;
                if(IsDisposed||Disposing||scene==null)return;
                Interrupt();CancelTaps();gait.Stop();
                RefreshVisibility(manual);
            }));
        }
    }
    public PetWindow(Action menu,Action dashboard){
        rightClick=menu;open=dashboard;
        FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;TopMost=true;
        AutoScaleMode=AutoScaleMode.None;StartPosition=FormStartPosition.Manual;
        Size=new Size(160,210);
        Rectangle work=Screen.PrimaryScreen.WorkingArea;
        Location=new Point(work.Right-Width-42,work.Bottom-Height);
        try{
            // The desktop window may be created before the service finishes first-run migration.
            var initial = File.Exists(positionFile) ? positionFile : Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"DeskMates","position.txt");
            string[] coords=File.ReadAllText(initial).Split(',');
            Location=new Point(int.Parse(coords[0]),int.Parse(coords[1]));
        }catch{}
        anchor=new Point(Right,Bottom);ReadSeats();
        clock.Tick+=delegate{Draw();};
        poll.Tick+=delegate{CheckDisplay();};
        click.Tick+=delegate{PlayPending();};
        SetStyle(ControlStyles.StandardDoubleClick,true);
        MouseDown+=delegate(object sender,MouseEventArgs e){
            if(e.Button==MouseButtons.Right){rightClick();return;}
            if(e.Button!=MouseButtons.Left)return;
            int hit=Hit(e.Location);if(hit<0)return;
            string id=scene.pets[hit].id;
            origin=Point.Round(show!=null&&show.Has(id)?show.At(id):floor[id]);Interrupt();
            if(e.Clicks>1&&pendingId==id){
                click.Stop();pendingId=null;pressed=false;Capture=false;open();return;
            }
            if(pendingId!=null)PlayPending();
            pressedId=id;down=Cursor.Position;pressed=true;Capture=true;
        };
        MouseMove+=delegate(object sender,MouseEventArgs e){
            if(pressed){
                Point pt=Cursor.Position;
                int x=pt.X-down.X,y=pt.Y-down.Y;
                if(!dragging&&Math.Abs(x)+Math.Abs(y)>5){dragging=true;taps.Clear();}
                if(dragging){floor.Move(pressedId,new Point(origin.X+x,origin.Y+y),true);Draw();}
            }else if(hovered!=Hit(e.Location)){hovered=Hit(e.Location);hoverAt=elapsed.ElapsedMilliseconds;}
        };
        MouseLeave+=delegate{hovered=-1;if(Visible)Draw();};
        MouseUp+=delegate(object sender,MouseEventArgs e){
            if(!pressed||e.Button!=MouseButtons.Left)return;
            pressed=false;Capture=false;
            if(dragging){
                dragging=false;landUntil=elapsed.ElapsedMilliseconds+500;
                landedId=pressedId;
                if(pressedId!=null&&scene.demo==null){
                    var point=floor[pressedId];
                    pinned[pressedId]=point;floor.Remember(pressedId,point);
                    anchor=new Point(point.X+cell,point.Y+cell*5/4);SavePosition();
                }
                LayoutPets();Draw();
            }else if(pressedId!=null){pendingId=pressedId;click.Start();}
            pressedId=null;
        };
    }
    private void PlayPending(){
        click.Stop();
        string id=pendingId;pendingId=null;
        if(id==null||!Visible||scene==null||scene.settings.paused||scene.settings.pass)return;
        var pet=Array.Find(scene.pets,p=>p.id==id);
        if(pet==null)return;
        taps[id]=art.BeginTap(pet,elapsed.ElapsedMilliseconds);
        moveUntil=landUntil=0;
        Draw();
    }
    private void CancelTaps(){
        click.Stop();pendingId=pressedId=null;taps.Clear();pressed=dragging=false;Capture=false;
    }
    private readonly OfficeFloor liveFloor=new OfficeFloor(),demoFloor=new OfficeFloor();
    private OfficeFloor floor {get{return scene.demo==null?liveFloor:demoFloor;}}
    private readonly CommonProps props=new CommonProps();
    private Point anchor;
    private string movingId,landedId;
    private bool menuOpen;
    private long cancelledThrough;
    private Rendezvous show;
    internal event Action<long> Performed;
    private long watching=-1;
    private static readonly string seatFile=Path.Combine(Path.GetDirectoryName(positionFile),"seats.txt");
    private readonly Dictionary<string,Point> pinned=new Dictionary<string,Point>();
    private void ReadSeats(){
        try{
            if(!File.Exists(seatFile))return;
            foreach(string line in File.ReadAllLines(seatFile)){
                string[] v=line.Split(',');int x,y;
                if(v.Length!=3||!int.TryParse(v[1],out x)||!int.TryParse(v[2],out y))continue;
                pinned[v[0]]=new Point(x,y);liveFloor.Remember(v[0],pinned[v[0]]);
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    private void SavePosition(){
        if(scene!=null&&scene.demo!=null)return;
        try{
            Directory.CreateDirectory(Path.GetDirectoryName(positionFile));
            File.WriteAllText(positionFile,(anchor.X-160)+","+(anchor.Y-210));
            var lines=new List<string>();
            foreach(var item in pinned)lines.Add(item.Key+","+item.Value.X+","+item.Value.Y);
            File.WriteAllLines(seatFile,lines);
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    private void Interrupt(){
        watching=-1;
        if(scene!=null&&scene.meeting!=null)cancelledThrough=Math.Max(cancelledThrough,scene.meeting.start);
        show=null;moveUntil=0;
    }
    public void MenuOpen(bool value){menuOpen=value;if(value)Interrupt();if(Visible)Draw();}
    private int Hit(Point pt){
        if(scene==null||cell<1)return -1;
        var p=new PointF(pt.X+Left,pt.Y+Top);
        int nearest=-1;
        float distance=float.MaxValue;
        for(int i=scene.pets.Length-1;i>=0;i--){
            var id=scene.pets[i].id;
            PointF at=show!=null&&show.Has(id)?show.At(id):floor[id];
            float dx=Math.Abs(p.X-at.X-cell*.5f);
            if(dx<distance&&new RectangleF(at.X,at.Y,cell,cell*1.25f).Contains(p)){
                nearest=i;distance=dx;
            }
        }
        return nearest;
    }
    public void MoveTo(Screen display){
        Interrupt();pinned.Clear();liveFloor.Clear();demoFloor.Clear();
        var work=display.WorkingArea;
        anchor=new Point(work.Right-32,work.Bottom);
        Location=new Point(anchor.X-Width,anchor.Y-Height);
        LayoutPets();SavePosition();CheckDisplay();Draw();
    }
    private void LayoutPets(){
        if(scene==null||dragging)return;
        var work=Screen.FromPoint(new Point(anchor.X-1,anchor.Y-1)).WorkingArea;
        float dpi=1;
        try{dpi=Math.Max(1,GetDpiForWindow(Handle)/96f);}catch(EntryPointNotFoundException){}
        int width=(int)(175*dpi*scene.settings.size/100);
        if(!floor.Work.IsEmpty&&(work!=floor.Work||area!=scene.settings.area||width!=requested))Interrupt();
        requested=width;area=scene.settings.area;
        floor.Arrange(scene.pets,work,width,area,anchor);
        cell=floor.Cell;
        if(show==null)Size=floor.Bounds.Size;
    }
    private int requested;
    private void ReleaseArt(){
        props.Dispose();art.Reset();
        if(surface!=null){surface.Dispose();surface=null;}
    }
    public void Reload(){Interrupt();CancelTaps();ReleaseArt();if(Visible)Draw();}
    private void Suspend(){
        clock.Stop();Interrupt();CancelTaps();gait.Stop();hovered=-1;
        Hide();
        if(surface!=null)ReleaseArt();
    }
    public void Disconnect(){
        poll.Stop();Suspend();scene=null;full=false;
    }
    public void UpdateScene(Scene value,bool hidden){
        if(value==null||value.settings==null||value.pets==null||value.pets.Length==0){
            Disconnect();return;
        }
        var visit=value.meeting;
        if(visit!=null&&(visit.from==visit.to||!Array.Exists(value.pets,p=>p.id==visit.from)||
           !Array.Exists(value.pets,p=>p.id==visit.to)))value.meeting=null;
        if(value.packsVersion>0){
            bool reloaded=packsVersion>0&&value.packsVersion!=packsVersion;
            packsVersion=value.packsVersion;
            if(reloaded){Interrupt();CancelTaps();ReleaseArt();}
        }
        if(scene!=null&&scene.demo!=value.demo){
            Interrupt();CancelTaps();demoFloor.Clear();hovered=-1;
        }
        if(pressed&&(!Array.Exists(value.pets,p=>p.id==pressedId)||value.pets.Length!=scene.pets.Length||
           Array.Exists(value.pets,p=>!Array.Exists(scene.pets,q=>p.id==q.id))))CancelTaps();
        if(scene==null||!Array.Exists(value.pets,p=>Array.Exists(scene.pets,q=>p.id==q.id)))entered=elapsed.ElapsedMilliseconds;
        if(value.settings.paused||value.settings.pass)CancelTaps();
        else if(taps.Count!=0||pendingId!=null||pressedId!=null){
            var present=new HashSet<string>();
            foreach(var pet in value.pets)present.Add(pet.id);
            foreach(var id in new List<string>(taps.Keys))if(!present.Contains(id))taps.Remove(id);
            if(pendingId!=null&&!present.Contains(pendingId)){click.Stop();pendingId=null;}
            if(pressedId!=null&&!present.Contains(pressedId))pressedId=null;
        }
        if(scene!=null&&scene.meeting!=null&&value.meeting!=null&&value.meeting.start==scene.meeting.start&&
           value.pets.Length!=scene.pets.Length&&floor.Cell*value.pets.Length>floor.Work.Width)Interrupt();
        art.RetireScenes(value.pets,value.meeting!=null);
        scene=value;
        if(pass!=scene.settings.pass){pass=scene.settings.pass;UpdateStyles();hovered=-1;}
        RefreshVisibility(hidden);
    }
    private void CheckDisplay(){
        if(scene==null)return;
        Rect r;
        Rectangle b=Display.Bounds;
        IntPtr front=GetForegroundWindow();
        bool blocked=scene.settings.fullScreen && front!=Handle && GetWindowRect(front,out r)
            && r.left<=b.Left && r.top<=b.Top && r.right>=b.Right && r.bottom>=b.Bottom
            && (r.right-r.left==b.Width && r.bottom-r.top==b.Height);
        if(blocked!=full){full=blocked;RefreshVisibility(manual);return;}
        if(!dragging&&Visible){
            var before=floor.Bounds;
            LayoutPets();
            if(scene.settings.paused&&before!=floor.Bounds)Draw();
        }
    }
    public void RefreshVisibility(bool hidden){
        manual=hidden;
        if(scene==null)return;
        poll.Enabled=scene.settings.enabled&&!manual;
        if(!scene.settings.enabled||manual||full){
            Suspend();return;
        }
        LayoutPets();
        if(!Visible){Location=floor.Bounds.Location;Show();}
        Draw();
    }
    private void Draw(){
        if(!Visible||scene==null||cell<1)return;
        long now=elapsed.ElapsedMilliseconds;
        var cfg=scene.settings;
        if(!cfg.paused)frame=now;
        long wall=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        var m=scene.meeting;
        if(menuOpen||pressed||pendingId!=null||taps.Count>0||cfg.paused||
           (scene.demo==null&&(cfg.visits=="off"||cfg.mode=="quiet")))Interrupt();
        var previous=show;
        show=m!=null&&m.start>cancelledThrough&&wall>=m.start&&wall<m.end
            ?new Rendezvous(floor,m,wall,cfg.visits=="quiet"&&scene.demo==null):null;
        if(previous!=null&&show!=null&&previous.visit.start==show.visit.start&&!previous.SameRoute(show))Interrupt();
        if(previous!=null&&watching==previous.visit.start&&wall>=previous.visit.end){
            watching=-1;
            if(wall<previous.visit.end+1500&&Performed!=null)Performed(previous.visit.start);
        }
        if(show!=null&&scene.demo==null&&wall<m.start+1800)watching=m.start;
        int fps=show==null?5:30;
        bool idle=true;
        foreach(var p in scene.pets){
            Characters.Tap active;
            if(taps.TryGetValue(p.id,out active)&&now>=active.until)taps.Remove(p.id);
            if(p.active>0||p.phase=="finishing"||p.phase=="rest")fps=30;
            if(p.count>0||p.level>0||!String.IsNullOrEmpty(p.action))idle=false;
        }
        if(now>nextMove){
            nextMove=now+(cfg.mode=="playful"?16000:38000);
            if(idle&&now>5000){
                int k=Array.FindIndex(scene.pets,p=>p.id==movingId);
                movingId=scene.pets[(k+1)%scene.pets.Length].id;
                moveUntil=now+4500;
            }
        }
        if(!idle||cfg.mode=="quiet"||area=="fixed"||pressed||menuOpen||show!=null||scene.demo!=null)moveUntil=0;
        bool walking=now<moveUntil&&now>=landUntil&&taps.Count==0&&pendingId==null&&hovered<0&&!cfg.paused&&
            Array.Exists(scene.pets,p=>p.id==movingId);
        if(walking){
            var pt=floor[movingId];
            var next=gait.Advance(new Rectangle(pt.X,pt.Y,cell,cell*5/4),floor.Work,cell,now,area=="free");
            floor.Move(movingId,next,false);
            if(next!=pt&&floor[movingId]==pt){moveUntil=0;walking=false;gait.Reverse();}
        }
        if(!walking)gait.Stop();
        Rectangle bounds=show==null?floor.Bounds:show.bounds;
        if(surface==null||surface.bitmap.Width<bounds.Width||surface.bitmap.Height<bounds.Height||
           surface.bitmap.Width>bounds.Width+cell||surface.bitmap.Height>bounds.Height+cell){
            var oldSurface=surface;
            surface=new Surface(new Size(bounds.Width+(walking?cell/2:0),bounds.Height+(walking&&area=="free"?cell/2:0)));
            if(oldSurface!=null)oldSurface.Dispose();
        }
        PaintScene(surface.bitmap,bounds,now,wall,walking,ref fps);
        Submit(bounds.Location,bounds.Size,(byte)(cfg.opacity*255/100));
        clock.Interval=FrameInterval(cfg,walking,fps);
        clock.Enabled=!cfg.paused;
    }
    internal static int FrameInterval(PetConfig cfg,bool walking,int fps){
        // Only change the sampling interval. Story beats and gait use elapsed time.
        int interval=walking?15:fps>=30?30:1000/fps;
        return cfg.powerSave?Math.Max(interval,walking?33:60):interval;
    }
    private void PaintScene(Bitmap bitmap,Rectangle bounds,long now,long wall,bool walking,ref int fps){
        var cfg=scene.settings;
        var m=scene.meeting;
        using(var g=Graphics.FromImage(bitmap)){
            g.Clear(Color.Transparent);
            g.SmoothingMode=SmoothingMode.AntiAlias;
            g.InterpolationMode=InterpolationMode.HighQualityBicubic;
            g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
            g.TranslateTransform(-bounds.X,-bounds.Y);
            if(show!=null&&show.travel&&show.age>=300&&show.age<7300){
                show.illustrated=art.PrepareDuet(show);
                if(cfg.facilities)props.Load(art.SharedPath);
                foreach(var p in scene.pets)if(show.Has(p.id)){
                    bool replace=cfg.facilities&&props.ReplacesDesk(show)&&p.id==show.Host;
                    if(replace&&show.open>=.5f)continue;
                    var back=g.Save();
                    Point pos=floor[p.id];
                    g.TranslateTransform(pos.X,pos.Y);g.ScaleTransform(cell/200f,cell/200f);
                    float fold=.27f*show.progress;
                    if(replace)fold+=(1-fold)*Rendezvous.Ease(2*show.open);
                    g.TranslateTransform(100*fold,225*fold);g.ScaleTransform(1-fold,1-fold);
                    art.EmptyDesk(g,p,frame,wall);g.Restore(back);
                }
                if(show.OnCel)art.DrawDuet(g,show);
            }
            for(int i=0;i<scene.pets.Length;i++){
                Pet p=scene.pets[i];
                bool visiting=show!=null&&show.Has(p.id);
                bool travelling=visiting&&show.travel&&show.age>=300&&show.age<7300;
                PointF at=travelling?show.At(p.id):floor[p.id];
                var state=g.Save();
                g.TranslateTransform(at.X,at.Y);g.ScaleTransform(cell/200f,cell/200f);
                bool hover=i==hovered&&!dragging&&now-hoverAt>400;
                Characters.Tap tap;
                taps.TryGetValue(p.id,out tap);
                bool strolling=walking&&p.id==movingId;
                bool paired=m!=null&&(p.id==m.from||p.id==m.to);
                string action=dragging&&p.id==pressedId?"drag":now<landUntil&&p.id==landedId?"land":tap!=null?"tap":strolling?"walk":paired?"":p.action;
                if(action!="sleep"){
                    if(action!=""||now-entered<500)fps=30;
                    else fps=Math.Max(fps,10);
                }
                string speech=cfg.dialogue&&cfg.mode!="quiet"?(visiting?show.Speech(p.id):paired||show!=null?"":p.line):"";
                if(tap!=null)speech=cfg.dialogue&&cfg.mode!="quiet"?tap.line:"";
                else if(hover&&pendingId!=p.id&&show==null)speech=(!String.IsNullOrEmpty(p.model)?p.model:p.name)+" · "+(p.waiting>0?"工作 "+p.active+" · 等待 "+p.waiting:p.count+" 个任务")+"\n"+p.tokens.ToString("N0")+" Token · "+p.minutes+" 分钟";
                if(scene.demo!=null&&tap==null&&!paired&&show==null)speech="预演  "+speech;
                if(!String.IsNullOrEmpty(speech))Balloon(g,speech,tap!=null||visiting||p.scout!=null);
                var body=g.Save();
                float y=(float)(Math.Max(0,1-(now-entered)/400.0)*145);
                if(action=="land")y-=(float)(Math.Abs(Math.Sin((landUntil-now)/500.0*Math.PI))*12);
                if(strolling)y-=gait.Lift;
                if(action=="highfive"||action=="crown")y-=(float)(Math.Abs(Math.Sin(frame/140.0)*9));
                if(!cfg.paused)g.TranslateTransform(0,y);
                if(travelling&&show.OnCel){
                    if(scene.crown==p.id)art.VisitorCrown(g,p);
                }else if(travelling)show.Actor(g,art,p,scene.crown==p.id,frame);
                else if(visiting&&show.meeting&&!show.travel&&cfg.visits!="quiet"&&show.React(g,art,p,scene.crown==p.id,1)){
                    fps=30;
                }else{
                    if(visiting&&show.meeting&&!show.travel&&cfg.visits!="quiet")action=m.kind=="handoff"&&p.id==m.to?"receive":m.kind=="print"?"read":m.kind;
                    if(art.Draw(g,p,action,scene.crown==p.id,frame,cfg.mode,strolling?gait:null,tap,wall)&&action!="sleep")fps=Math.Max(fps,30);
                }
                g.Restore(body);
                string label=BadgeText(p,cfg.showNames,i==0?scene.hiddenCount:0);
                if(label.Length>0)Badge(g,label);
                g.Restore(state);
            }
            if(show!=null){
                if(show.travel&&!show.illustrated&&!show.visit.personal&&show.meeting&&show.visit.kind!="highfive")props.LoadHandheld(art.SharedPath);
                props.Draw(g,show,cfg.facilities,art);
            }
        }
    }
    private static void Balloon(Graphics g,string text,bool balance){
        using(var shape=Characters.Round(3,3,194,46,13))
        using(var brush=new SolidBrush(Color.FromArgb(251,251,253,255)))
        using(var pen=new Pen(Color.FromArgb(196,204,229),1.6f))
        using(var f=new Font("Microsoft YaHei UI",13,GraphicsUnit.Pixel))
        using(var fmt=new StringFormat{Alignment=StringAlignment.Center,LineAlignment=StringAlignment.Center,Trimming=StringTrimming.EllipsisCharacter}){
            if(balance&&text.Length>1&&g.MeasureString(text,f).Width>184){
                int mid=text.Length/2,split=mid;
                const string stops="，。！？……、";
                // Prefer a pause close to the midpoint and keep punctuation with its phrase.
                for(int i=1;i<text.Length;i++){
                    if(stops.IndexOf(text[i-1])<0||stops.IndexOf(text[i])>=0)continue;
                    if(Math.Abs(i-mid)>text.Length/4)continue;
                    if(split==mid||Math.Abs(i-mid)<Math.Abs(split-mid))split=i;
                    if(split==mid)break;
                }
                while(split<text.Length&&stops.IndexOf(text[split])>=0)split++;
                if(split<text.Length)text=text.Insert(split,"\n");
            }
            g.FillPath(brush,shape);g.DrawPath(pen,shape);
            g.DrawString(text,f,Brushes.MidnightBlue,new RectangleF(7,4,186,43),fmt);
        }
    }
    internal static string BadgeText(Pet p,bool showNames,int hiddenCount){
        string label=showNames?p.name??"":"";
        if(p.waiting>0){
            if(p.active>0)label+=" ×"+p.active;
            label+=" 等待 "+p.waiting;
        }else if(p.count>1)label+=" ×"+p.count;
        if(hiddenCount>0)label+="  +"+hiddenCount;
        return label.TrimStart();
    }
    private static void Badge(Graphics g,string text){
        using(var f=new Font("Segoe UI",12,FontStyle.Bold,GraphicsUnit.Pixel))
        using(var b=new SolidBrush(Color.FromArgb(236,40,45,83))){
            float w=g.MeasureString(text,f).Width;
            using(var shape=Characters.Round(92-w/2,228,w+16,20,9))g.FillPath(b,shape);
            g.DrawString(text,f,Brushes.White,100-w/2,230);
        }
    }
    private void Submit(Point pos,Size size,byte opacity){
        var src=Point.Empty;
        var blend=new Blend{alpha=opacity,format=1};
        // UpdateLayeredWindow can bypass the WM_WINDOWPOSCHANGED message that
        // keeps WinForms' cached Bounds in sync with the native window.
        if(UpdateLayeredWindow(Handle,IntPtr.Zero,ref pos,ref size,surface.dc,ref src,0,ref blend,2)
            &&(pos!=Location||Size!=size))UpdateBounds();
    }
    protected override void Dispose(bool disposing){
        if(disposing){
            clock.Dispose();poll.Dispose();click.Dispose();ReleaseArt();
        }
        base.Dispose(disposing);
    }
}
