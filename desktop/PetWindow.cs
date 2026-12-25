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
    private long hoverAt,landUntil,moveUntil,nextMove,frame,entered,deliveryAt,deliverySerial;
    private string area;
    private readonly System.Diagnostics.Stopwatch elapsed=System.Diagnostics.Stopwatch.StartNew();
    private static readonly string positionFile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"StarMates","position.txt");
    public Screen Display {get{return Screen.FromControl(this);}}
    protected override bool ShowWithoutActivation {get{return true;}}
    protected override CreateParams CreateParams {
        get{var c=base.CreateParams;c.ExStyle|=0x08080080|(pass?0x20:0);return c;}
    }
    protected override void WndProc(ref Message m){
        if(m.Msg==0x21){m.Result=new IntPtr(3);return;}
        base.WndProc(ref m);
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
        clock.Tick+=delegate{Draw();};
        poll.Tick+=delegate{CheckDisplay();};
        click.Tick+=delegate{PlayPending();};
        SetStyle(ControlStyles.StandardDoubleClick,true);
        MouseDown+=delegate(object sender,MouseEventArgs e){
            if(e.Button==MouseButtons.Right){rightClick();return;}
            if(e.Button!=MouseButtons.Left||scene==null||cell<1||e.X<0||e.X/cell>=scene.pets.Length)return;
            string id=scene.pets[e.X/cell].id;
            if(e.Clicks>1&&pendingId==id){
                click.Stop();pendingId=null;pressed=false;Capture=false;open();return;
            }
            if(pendingId!=null)PlayPending();
            pressedId=id;down=Cursor.Position;origin=Location;pressed=true;Capture=true;
        };
        MouseMove+=delegate(object sender,MouseEventArgs e){
            if(pressed){
                Point pt=Cursor.Position;
                int x=pt.X-down.X,y=pt.Y-down.Y;
                if(!dragging&&Math.Abs(x)+Math.Abs(y)>5){dragging=true;taps.Clear();}
                if(dragging){Location=new Point(origin.X+x,origin.Y+y);Draw();}
            }else if(hovered!=e.X/Math.Max(1,cell)){hovered=e.X/Math.Max(1,cell);hoverAt=elapsed.ElapsedMilliseconds;}
        };
        MouseLeave+=delegate{hovered=-1;if(Visible)Draw();};
        MouseUp+=delegate(object sender,MouseEventArgs e){
            if(!pressed||e.Button!=MouseButtons.Left)return;
            pressed=false;Capture=false;
            if(dragging){
                dragging=false;landUntil=elapsed.ElapsedMilliseconds+500;
                LayoutPets();SavePosition();Draw();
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
        click.Stop();pendingId=pressedId=null;taps.Clear();
    }
    private void SavePosition(){
        try{File.WriteAllText(positionFile,Left+","+Top);}catch(IOException){}catch(UnauthorizedAccessException){}
    }
    public void MoveTo(Screen display){
        Location=new Point(display.WorkingArea.Right-Width-32,display.WorkingArea.Bottom-Height);
        LayoutPets();SavePosition();CheckDisplay();
    }
    private void LayoutPets(){
        if(scene==null||dragging)return;
        var work=Display.WorkingArea;
        float dpi=1;
        try{dpi=Math.Max(1,GetDpiForWindow(Handle)/96f);}catch(EntryPointNotFoundException){}
        int count=Math.Max(1,scene.pets.Length);
        int width=Math.Min(work.Width/count,(int)(175*dpi*scene.settings.size/100));
        int bottom=area==null||scene.settings.area=="taskbar"?work.Bottom:Bottom;
        if(area==null&&scene.settings.area=="fixed"&&File.Exists(positionFile))bottom=Bottom;
        area=scene.settings.area;
        int right=Right;
        cell=width;
        Size=new Size(width*count,width*5/4);
        Location=new Point(Math.Max(work.Left,Math.Min(right,work.Right)-Width),Math.Max(work.Top,Math.Min(bottom,work.Bottom)-Height));
    }
    public void Reload(){CancelTaps();art.Reset();if(Visible)Draw();}
    public void UpdateScene(Scene value,bool hidden){
        if(value.packsVersion>0){
            bool reloaded=packsVersion>0&&value.packsVersion!=packsVersion;
            packsVersion=value.packsVersion;
            if(reloaded)Reload();
        }
        if(value.pets[0].action=="handoff"&&value.pets[0].serial!=deliverySerial){
            deliveryAt=elapsed.ElapsedMilliseconds;deliverySerial=value.pets[0].serial;
        }
        if(scene==null || value.pets.Length!=scene.pets.Length || value.pets[0].id!=scene.pets[0].id)entered=elapsed.ElapsedMilliseconds;
        if(value.settings.paused||value.settings.pass)CancelTaps();
        else if(taps.Count!=0||pendingId!=null||pressedId!=null){
            var present=new HashSet<string>();
            foreach(var pet in value.pets)present.Add(pet.id);
            foreach(var id in new List<string>(taps.Keys))if(!present.Contains(id))taps.Remove(id);
            if(pendingId!=null&&!present.Contains(pendingId)){click.Stop();pendingId=null;}
            if(pressedId!=null&&!present.Contains(pressedId))pressedId=null;
        }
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
        if(blocked!=full){full=blocked;RefreshVisibility(manual);}
        if(!dragging)LayoutPets();
    }
    public void RefreshVisibility(bool hidden){
        manual=hidden;
        if(scene==null)return;
        poll.Enabled=scene.settings.enabled&&!manual;
        if(!scene.settings.enabled||manual||full){
            CancelTaps();Hide();clock.Stop();gait.Stop();pressed=dragging=false;hovered=-1;return;
        }
        LayoutPets();
        if(!Visible)Show();
        Draw();
    }
    private void Draw(){
        if(!Visible||scene==null||cell<1)return;
        long now=elapsed.ElapsedMilliseconds;
        var cfg=scene.settings;
        if(!cfg.paused)frame=now;
        int fps=5;
        bool idle=true;
        foreach(var p in scene.pets){
            Characters.Tap active;
            if(taps.TryGetValue(p.id,out active)&&now>=active.until)taps.Remove(p.id);
            if(p.active>0||p.phase=="finishing"||p.phase=="rest")fps=30;
            if(p.count>0||p.level>0||!String.IsNullOrEmpty(p.action))idle=false;
        }
        if(now>nextMove){
            nextMove=now+(cfg.mode=="playful"?16000:38000);
            if(idle&&cfg.mode!="quiet"&&area!="fixed"&&now>5000)moveUntil=now+4500;
        }
        if(!idle||cfg.mode=="quiet"||area=="fixed"||pressed)moveUntil=0;
        bool walking=now<moveUntil&&now>=landUntil&&taps.Count==0&&pendingId==null&&hovered<0&&!cfg.paused;
        Point destination=Location;
        if(walking){
            Rectangle work=Display.WorkingArea;
            walking=Width<work.Width;
            if(walking)destination=gait.Advance(Bounds,work,cell,now,area=="free");
        }
        if(!walking)gait.Stop();
        if(surface==null||surface.bitmap.Size!=Size){
            if(surface!=null)surface.Dispose();
            surface=null;
            surface=new Surface(Size);
        }
        using(var g=Graphics.FromImage(surface.bitmap)){
            g.Clear(Color.Transparent);
            g.SmoothingMode=SmoothingMode.AntiAlias;
            g.InterpolationMode=InterpolationMode.HighQualityBicubic;
            g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
            for(int i=0;i<scene.pets.Length;i++){
                var state=g.Save();
                g.TranslateTransform(i*cell,0);g.ScaleTransform(cell/200f,cell/200f);
                Pet p=scene.pets[i];
                bool hover=i==hovered&&!dragging&&now-hoverAt>400;
                Characters.Tap tap;
                taps.TryGetValue(p.id,out tap);
                string action=dragging?"drag":now<landUntil?"land":tap!=null?"tap":walking?"walk":p.action;
                if(action!="sleep"){
                    if(action!=""||now-entered<500)fps=30;
                    else fps=Math.Max(fps,10);
                }
                string speech=cfg.dialogue?p.line:"";
                if(tap!=null)speech=cfg.dialogue&&cfg.mode!="quiet"?tap.line:"";
                else if(hover&&pendingId!=p.id)speech=(!String.IsNullOrEmpty(p.model)?p.model:p.name)+" · "+(p.waiting>0?"工作 "+p.active+" · 等待 "+p.waiting:p.count+" 个任务")+"\n"+p.tokens.ToString("N0")+" Token · "+p.minutes+" 分钟";
                if(scene.demo!=null&&tap==null)speech="预演  "+speech;
                if(!String.IsNullOrEmpty(speech))Balloon(g,speech,tap!=null);
                var body=g.Save();
                float y=(float)(Math.Max(0,1-(now-entered)/400.0)*145);
                if(action=="land")y-=(float)(Math.Abs(Math.Sin((landUntil-now)/500.0*Math.PI))*12);
                if(walking)y-=gait.Lift;
                if(action=="highfive"||action=="crown")y-=(float)(Math.Abs(Math.Sin(frame/140.0))*9);
                if(!cfg.paused)g.TranslateTransform(0,y);
                if(art.Draw(g,p,action,scene.crown==p.id,frame,cfg.mode,walking?gait:null,tap)&&action!="sleep")fps=Math.Max(fps,30);
                g.Restore(body);
                string label=p.name+(p.waiting>0?(p.active>0?" ×"+p.active:"")+" 等待"+p.waiting:p.count>1?" ×"+p.count:"")+(i==0&&scene.hiddenCount>0?"  +"+scene.hiddenCount:"");
                Badge(g,label);
                g.Restore(state);
            }
            if(!dragging&&scene.pets.Length>=2&&scene.pets[0].action=="handoff"&&scene.pets[1].action=="receive"){
                g.ScaleTransform(cell/200f,cell/200f);
                Characters.Deliver(g,frame-deliveryAt);
            }
        }
        // Commit position and pixels together, including the frame at a reversal.
        Submit(destination,(byte)(cfg.opacity*255/100));
        clock.Interval=walking?15:fps>=30?30:1000/fps;
        clock.Enabled=!cfg.paused;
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
    private static void Badge(Graphics g,string text){
        using(var f=new Font("Segoe UI",12,FontStyle.Bold,GraphicsUnit.Pixel))
        using(var b=new SolidBrush(Color.FromArgb(236,40,45,83))){
            float w=g.MeasureString(text,f).Width;
            using(var shape=Characters.Round(92-w/2,228,w+16,20,9))g.FillPath(b,shape);
            g.DrawString(text,f,Brushes.White,100-w/2,230);
        }
    }
    private void Submit(Point pos,byte opacity){
        var src=Point.Empty;var size=surface.bitmap.Size;
        var blend=new Blend{alpha=opacity,format=1};
        // UpdateLayeredWindow can bypass the WM_WINDOWPOSCHANGED message that
        // keeps WinForms' cached Bounds in sync with the native window.
        if(UpdateLayeredWindow(Handle,IntPtr.Zero,ref pos,ref size,surface.dc,ref src,0,ref blend,2)
            &&pos!=Location)UpdateBounds();
    }
    protected override void Dispose(bool disposing){
        if(disposing){
            clock.Dispose();poll.Dispose();click.Dispose();art.Reset();
            if(surface!=null){surface.Dispose();surface=null;}
        }
        base.Dispose(disposing);
    }
}
