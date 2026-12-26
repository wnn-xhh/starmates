using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Collections.Generic;
using System.IO;

// Positions are screen-space desk origins. Neither SSE order nor a visit changes ownership.
internal sealed class OfficeFloor {
    readonly Dictionary<string,Point> seats=new Dictionary<string,Point>();
    readonly Dictionary<string,Point> saved=new Dictionary<string,Point>();
    Rectangle work;
    int cell,height;
    string area;
    internal Point this[string id] {get{return seats[id];}}
    internal Rectangle Bounds {get;private set;}
    internal int Cell {get{return cell;}}
    internal Rectangle Work {get{return work;}}
    internal void Remember(string id,Point point){saved[id]=point;}
    internal void Clear(){seats.Clear();saved.Clear();}
    internal void Arrange(Pet[] pets,Rectangle screen,int requested,string range,Point anchor){
        int n=pets.Length;
        int size=Math.Max(1,Math.Min(requested,Math.Min(screen.Height*4/5,screen.Width/n)));
        bool reset=cell!=size||screen!=work||area!=range;
        area=range;work=screen;cell=size;height=size*5/4;
        var previous=new Dictionary<string,Point>(seats);
        seats.Clear();
        int pitch=Math.Min((int)(cell*1.96),n==1?cell:(screen.Width-cell)/(n-1));
        int left=Math.Max(screen.Left,Math.Min(anchor.X,screen.Right)-cell-pitch*(n-1));
        // Retain existing occupants before adding newcomers. Manual placements have priority on resize.
        for(int pass=0;pass<3;pass++)for(int i=0;i<n;i++){
            string id=pets[i].id;
            if(seats.ContainsKey(id))continue;
            Point pos;
            if(pass==0){
                if((reset||!previous.TryGetValue(id,out pos))&&!saved.TryGetValue(id,out pos))continue;
            }else if(pass==1){
                if(!previous.TryGetValue(id,out pos))continue;
            }else{
                pos=new Point(left+i*pitch,anchor.Y-height);
                // A new arrival next to a single occupied seat needs room for a conversation.
                if(previous.Count>0&&seats.Count>0){
                    foreach(var other in seats.Values){
                        var a=Limit(new Point(other.X-pitch,other.Y));
                        var b=Limit(new Point(other.X+pitch,other.Y));
                        if(other.X-a.X>=pitch&&Fits(a,id)){pos=a;break;}
                        if(b.X-other.X>=pitch&&Fits(b,id)){pos=b;break;}
                    }
                }
            }
            Point result;
            if(!FindSpace(pos,id,out result)){
                // A fragmented row can be full even when the total width fits.
                // Pack in spatial order, preserving all saved positions for later.
                var order=new List<Pet>(pets);
                order.Sort(delegate(Pet a,Pet b){
                    Point pa,pb;
                    int ax=previous.TryGetValue(a.id,out pa)?pa.X:screen.Left-cell+Array.IndexOf(pets,a);
                    int bx=previous.TryGetValue(b.id,out pb)?pb.X:screen.Left-cell+Array.IndexOf(pets,b);
                    return ax.CompareTo(bx);
                });
                for(int k=0;k<n;k++)seats[order[k].id]=Limit(new Point(left+k*pitch,anchor.Y-height));
                UpdateBounds();return;
            }
            seats.Add(id,result);
        }
        UpdateBounds();
    }
    Point Limit(Point p){
        return new Point(Math.Max(work.Left,Math.Min(work.Right-cell,p.X)),
            area=="taskbar"?work.Bottom-height:Math.Max(work.Top,Math.Min(work.Bottom-height,p.Y)));
    }
    bool Fits(Point p,string id){
        foreach(var kv in seats)if(kv.Key!=id&&Math.Abs(kv.Value.X-p.X)<cell&&Math.Abs(kv.Value.Y-p.Y)<height)return false;
        return true;
    }
    bool FindSpace(Point wanted,string id,out Point result){
        wanted=Limit(wanted);result=wanted;
        if(Fits(wanted,id))return true;
        var xs=new List<int>{work.Left,work.Right-cell,wanted.X};
        var ys=new List<int>{wanted.Y};
        foreach(var v in seats.Values){xs.Add(v.X-cell);xs.Add(v.X+cell);
            if(area!="taskbar"){ys.Add(v.Y-height);ys.Add(v.Y+height);}}
        long best=long.MaxValue;
        foreach(int x in xs)foreach(int y in ys){
            Point p=Limit(new Point(x,y));
            long cost=(long)(p.X-wanted.X)*(p.X-wanted.X)+(long)(p.Y-wanted.Y)*(p.Y-wanted.Y);
            if(cost<best&&Fits(p,id)){result=p;best=cost;}
        }
        return best!=long.MaxValue;
    }
    internal void Move(string id,Point p,bool drag){
        if(!seats.ContainsKey(id))return;
        if(drag){Point next;if(FindSpace(p,id,out next))seats[id]=next;}
        else if(Fits(Limit(p),id))seats[id]=Limit(p);
        UpdateBounds();
    }
    void UpdateBounds(){
        var rect=Rectangle.Empty;
        foreach(Point p in seats.Values){
            var r=new Rectangle(p.X,p.Y,cell,height);
            rect=rect.IsEmpty?r:Rectangle.Union(rect,r);
        }
        Bounds=rect;
    }
    // Use the full footprint, including speech, equipment, crown and badge.
    // If the straight line is occupied, both partners first walk to a clear
    // horizontal lane, then meet. The return follows exactly the same path.
    bool ClearSweep(Visit v,Rectangle rect){
        foreach(var kv in seats)if(kv.Key!=v.from&&kv.Key!=v.to&&
            rect.IntersectsWith(new Rectangle(kv.Value.X,kv.Value.Y,cell,height)))return false;
        return true;
    }
    bool CanReachLane(Visit v,Point p,int y){
        var sweep=new Rectangle(p.X,Math.Min(p.Y,y),cell,Math.Abs(p.Y-y)+height);
        return ClearSweep(v,sweep);
    }
    internal bool Route(Visit v,out PointF da,out PointF db,out bool detour){
        Point a=seats[v.from],b=seats[v.to];
        da=a;db=b;detour=false;
        int distance=Math.Abs(a.X-b.X);
        if(area=="fixed"||distance<cell||distance>cell*6)return false;
        var sweep=Rectangle.Union(new Rectangle(a.X,a.Y,cell,height),new Rectangle(b.X,b.Y,cell,height));
        float middle=(a.X+b.X)*.5f,y=(a.Y+b.Y)*.5f;
        if(!ClearSweep(v,sweep)){
            if(area!="free")return false;
            float cost=float.MaxValue;
            foreach(var kv in seats){
                if(kv.Key==v.from||kv.Key==v.to)continue;
                for(int sign=-1;sign<=1;sign+=2){
                    int lane=kv.Value.Y+sign*(height+2);
                    if(lane<work.Top||lane+height>work.Bottom)continue;
                    float d=Math.Max(Math.Abs(lane-a.Y),Math.Abs(lane-b.Y));
                    if(d>=cost||d+distance*.5f>cell*4.6f)continue;
                    if(!ClearSweep(v,new Rectangle(sweep.X,lane,sweep.Width,height))||
                       !CanReachLane(v,a,lane)||!CanReachLane(v,b,lane))continue;
                    cost=d;y=lane;
                }
            }
            if(cost==float.MaxValue)return false;
            detour=true;
        }else if(Math.Abs(a.Y-b.Y)>cell*3)return false;
        float gap=Math.Sign(b.X-a.X)*Math.Min(distance*.5f,cell*.515f);
        da=new PointF(middle-gap,y);db=new PointF(middle+gap,y);
        return true;
    }
}

internal sealed partial class Characters {
    // Sheet, crop, shoe centre, sole, scale, palm reach and palm height.
    static readonly string[] guests={"gpt","deepseek","claude","minimax","gemini","doubao","grok","kimi","qwen","glm","intern"};
    static readonly int[,] marks={
        {0,0,348,216,331,462,42,92},{0,348,718,207,698,450,42,95},{0,718,1086,211,1074,444,41,97},
        {1,0,338,199,324,466,47,89},{1,338,710,201,683,449,48,93},{1,710,1086,191,1056,453,50,91},
        {2,0,342,209,315,476,46,90},{2,342,705,209,678,467,44,97},{2,705,1086,209,1054,450,46,95},
        {3,0,445,241,425,363,42,101},{3,445,887,237,873,355,42,91}
    };
    internal static bool SoftClap(string id){return id=="glm"||id=="qwen"||id=="kimi"||id=="claude";}
    internal static int Palm(string id,bool height){
        if(id=="glm")return height?92:36;
        if(id=="qwen")return height?88:40;
        if(id=="kimi")return height?88:41;
        if(id=="claude")return height?87:38;
        int row=Array.IndexOf(guests,id);return row<0?(height?92:45):marks[row,height?7:6];
    }
    internal bool Gesture(Graphics g,Pet p,int pose,bool crown,int direction){
        int row=Array.IndexOf(guests,p.id);
        var pack=Get(p.id);
        if(row<0||pack==null)return false;
        int sheet=marks[row,0];
        var bmp=Asset("gestures-"+sheet);
        if(bmp==null||bmp.Size!=(sheet==3?new Size(1774,887):new Size(1448,1086)))return false;
        int top=marks[row,1],h=marks[row,2]-top,w=bmp.Width/4;
        float scale=marks[row,5]/1000f;
        var saved=g.Save();
        if(direction<0){g.TranslateTransform(200,0);g.ScaleTransform(-1,1);}
        g.DrawImage(bmp,new RectangleF(100-marks[row,3]*scale,224+(top-marks[row,4])*scale,w*scale,h*scale),
            new RectangleF(pose*bmp.Width/4,top,w,h),GraphicsUnit.Pixel);
        g.Restore(saved);
        if(crown)DrawCrown(g,pack);
        return true;
    }
    internal bool Expression(Graphics g,Pet p,int number,long elapsed,bool crown,int direction){
        var pack=Get(p.id);
        var clip=GetClip(pack,"emote"+number.ToString("D2"));
        if(clip==null||clip.Length()==0)return false;
        var image=Load(p.id,clip.At(Math.Max(0,elapsed)%clip.Length(),clip.Length()));
        if(image==null)return false;
        var save=g.Save();
        if(direction<0){g.TranslateTransform(200,0);g.ScaleTransform(-1,1);}
        g.DrawImage(image,20,66,160,160);g.Restore(save);
        if(crown)DrawCrown(g,pack);
        return true;
    }
}

internal sealed class Rendezvous {
    internal readonly Visit visit;
    internal readonly bool travel,detour;
    internal readonly PointF a,b;
    internal readonly Point homeA,homeB;
    internal readonly Rectangle bounds;
    internal readonly float progress,open;
    internal readonly int age,cell;
    internal readonly bool moving,meeting;
    internal bool illustrated;
    readonly PointF targetA,targetB;
    internal static float Ease(float t){
        t=Math.Max(0,Math.Min(1,t));return t*t*(3-2*t);
    }
    static PointF Along(Point p,PointF q,float t){return new PointF(p.X+(q.X-p.X)*t,p.Y+(q.Y-p.Y)*t);}
    internal Rendezvous(OfficeFloor floor,Visit v,long now,bool still){
        visit=v;cell=floor.Cell;age=(int)(now-v.start);
        homeA=floor[v.from];homeB=floor[v.to];
        travel=floor.Route(v,out targetA,out targetB,out detour)&&!still;
        bounds=floor.Bounds;
        if(travel&&detour)bounds=Rectangle.Union(bounds,new Rectangle(homeA.X,(int)targetA.Y,cell,cell*5/4));
        int outward=Math.Min(age,7600-age);
        float t=travel?Math.Max(0,Math.Min(1,(outward-340)/1480f)):0;
        float ta=Tempo(outward,v.from),tb=Tempo(outward,v.to);
        progress=Ease(t);
        if(detour&&travel){
            // Move vertically before turning. Horizontal movement only begins
            // when both footprints have cleared the intervening desks.
            float dy=Math.Max(Math.Abs(homeA.Y-targetA.Y),Math.Abs(homeB.Y-targetB.Y));
            float turn=Math.Min(.72f,Math.Max(.27f,dy/(dy+Math.Abs(homeA.X-targetA.X)+cell*.18f)));
            a=Along(homeA,targetA,Ease((ta-turn)/(1-turn)));a.Y=Along(homeA,targetA,Ease(ta/turn)).Y;
            b=Along(homeB,targetB,Ease((tb-turn)/(1-turn)));b.Y=Along(homeB,targetB,Ease(tb/turn)).Y;
            inward=Ease((Math.Min(ta,tb)-turn)/(1-turn));
        }else{
            a=Along(homeA,targetA,Ease(ta));b=Along(homeB,targetB,Ease(tb));
            inward=Ease(Math.Min(ta,tb));
        }
        moving=t>0&&t<1;
        meeting=age>=1880&&age<5720;
        open=travel?Ease((outward-1230)/620f):Ease((outward-1850)/380f);
    }
    Performance Role(string id){
        return visit.beats==null||visit.beats.Length!=2?Performance.Fallback:visit.beats[id==visit.from?0:1]??Performance.Fallback;
    }
    float Tempo(int outward,string id){
        int wait=Role(id).delay;
        return Math.Max(0,Math.Min(1,(outward-340-wait)/(1480f-wait)));
    }
    internal bool SameRoute(Rendezvous r){
        return travel==r.travel&&detour==r.detour&&homeA==r.homeA&&homeB==r.homeB&&
            targetA==r.targetA&&targetB==r.targetB&&cell==r.cell;
    }
    internal string Host {get{return visit.duet==null?visit.from:visit.duet.left;}}
    readonly float inward;
    internal bool Has(string id){return visit.from==id||visit.to==id;}
    internal bool OnCel {
        get{
            var d=visit.duet;
            return illustrated&&meeting&&(d.pair==0||age>=d.times[0]&&age<d.until);
        }
    }
    internal int Cel(){
        var d=visit.duet;
        int time=d.reverse?7600-age:age;
        int n=0;
        while(n+1<d.times.Length&&time>=d.times[n+1])n++;
        return n;
    }
    internal float Reach(){
        return Ease((age-2670)/730f)*Ease((4740-age)/770f);
    }
    internal float Clap(){
        return Ease((age-3110)/480f)*Ease((4230-age)/480f);
    }
    internal PointF At(string id){
        PointF p=id==visit.from?a:b;
        if(!travel)return p;
        bool custom=illustrated&&visit.duet.pair>0;
        float step=illustrated&&!custom?.26f*inward:0;
        if(custom){
            float enter=Ease((age-visit.duet.times[0]+325)/325f),exit=Ease((visit.duet.until+325-age)/325f);
            step=.22f*enter*exit;
        }else if(!illustrated&&meeting){
            if(visit.personal)step=.076f*Reach();
            else if(visit.kind=="highfive")step=(Math.Abs(b.X-a.X)*.5f/cell-Characters.Palm(id,false)/200f)*Clap();
            else if(visit.kind=="snack")step=.163f*Reach();
            else if(visit.kind=="handoff"||visit.kind=="print")step=.145f*Reach();
            else if(visit.kind=="tea")step=.083f*Reach();
        }
        p.X+=Math.Sign((a.X+b.X)*.5f-p.X)*cell*step;
        return p;
    }
    internal string Speech(string id){
        if(visit.lines==null||visit.lines.Length<2)return "";
        if(age>=1550&&age<3520&&id==visit.from)return visit.lines[0];
        if(age>=3660&&age<5630&&id==visit.to)return visit.lines[1];
        return "";
    }
    internal bool React(Graphics g,Characters art,Pet p,bool crown,int direction){
        var role=Role(p.id);
        bool after=age>=role.exit;
        if(age<role.enter)return false;
        bool middle=!after&&age>=role.hold;
        int cue=after?role.response:middle?role.feature:role.cue;
        return cue>0&&art.Expression(g,p,cue,age-(after?role.exit:middle?role.hold:role.enter),crown,direction);
    }
    internal int Pose(bool first){
        if(!meeting||visit.personal)return 0;
        int lead=Role(first?visit.from:visit.to).lead;
        if(visit.kind=="highfive"){
            if(age<3000+lead+(first?0:90)||age>4330+lead)return 1;
            string id=first?visit.from:visit.to;
            return age>=3330+lead/2&&age<4030+lead/2&&!Characters.SoftClap(id)?3:2;
        }
        if(visit.kind=="join"){
            int t=age-lead;
            bool explaining=first?t<3520:t>=3520;
            return explaining?2:1;
        }
        if(visit.kind=="tea")return 1;
        int start=(first?2660:2930)+lead,stop=(first?4130:4380)+lead;
        return age<start||age>stop?1:-1;
    }
    internal void Actor(Graphics g,Characters art,Pet p,bool crown,long frame){
        bool first=p.id==visit.from;
        Point start=first?homeA:homeB;
        PointF current=At(p.id);
        int direction=(homeA.X<=homeB.X?1:-1)*(first?1:-1);
        int outward=Math.Min(age,7600-age);
        float dx=start.X-current.X,dy=start.Y-current.Y;
        double distance=detour?Math.Abs(dx)+Math.Abs(dy):Math.Sqrt(dx*dx+dy*dy);
        var role=Role(p.id);
        double steps=distance/(cell*role.stride);
        if(age>5720)steps=(4-steps%4)%4;
        bool stride=moving&&outward>418+role.delay&&outward<1710&&distance>1;
        float lift=stride?(float)(role.bounce*(1-Math.Cos(steps*Math.PI))):0;
        if(meeting){
            if(!visit.personal&&visit.kind=="highfive"){
                float crouch=Ease((age-2670-role.lead)/280f)*Ease((3350-age)/220f);
                float jump=p.id=="gemini"?9:p.id=="doubao"?6:p.id=="minimax"?4:0;
                float spring=Ease((age-3040-role.lead)/170f)*Ease((3550-age)/240f);
                lift=(103-Characters.Palm(p.id,true))*Clap()-role.bounce*1.7f*crouch+jump*spring;
            }else lift=role.bounce*.65f*(float)Math.Sin((age+role.lead+(first?0:610))/295.0);
        }
        g.TranslateTransform(0,-lift);
        if(age>5800&&age<7200)direction=-direction;
        if(outward<415+role.delay||(!meeting&&age>5720&&outward>=1780)){
            art.Visitor(g,p,"idle",crown,frame,0,1);return;
        }
        if(stride){
            art.Visitor(g,p,"walk",crown,frame,steps,direction);return;
        }
        if(meeting&&React(g,art,p,crown,direction))return;
        int pose=Pose(first);
        if(pose>=0&&art.Gesture(g,p,pose,crown,direction))return;
        string action=pose==3?"recent":pose==0?"idle":first?"handoff":"receive";
        art.Visitor(g,p,action,crown,frame,0,action=="receive"?-direction:direction);
    }
}

// Shared assets live once per desktop window. Portable props also work without the atlas.
internal sealed class CommonProps : IDisposable {
    Bitmap atlas;
    bool tried;
    static readonly string[] kinds={"tea","handoff","snack","join","print","highfive"};
    internal void Load(string path){
        if(tried)return;
        tried=true;
        try{using(var src=new Bitmap(path)){
            atlas=new Bitmap(768,512,System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
            using(var g=Graphics.FromImage(atlas)){
                g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                g.DrawImage(src,0,0,768,512);
            }
        }}catch(ArgumentException){}catch(IOException){}catch(UnauthorizedAccessException){}catch(OutOfMemoryException){}
    }
    Bitmap handheld;
    bool handTried;
    internal void LoadHandheld(string path){
        if(handTried)return;
        handTried=true;
        try{
            using(var sheet=new Bitmap(Path.Combine(Path.GetDirectoryName(path),"office-handheld.png"))){
                if(sheet.Width!=1254||sheet.Height!=1254)return;
                handheld=sheet.Clone(new Rectangle(Point.Empty,sheet.Size),System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
            }
        }catch(ArgumentException){}catch(IOException){}catch(UnauthorizedAccessException){}catch(OutOfMemoryException){}
    }
    public void Dispose(){
        if(atlas!=null)atlas.Dispose();
        if(handheld!=null)handheld.Dispose();
        atlas=null;handheld=null;handTried=tried=false;
    }
    // Ink bounds, in source pixels. Centre on the actual item, not the transparent padding.
    static readonly Rectangle[] items={
        Rectangle.FromLTRB(11,84,303,278),
        Rectangle.FromLTRB(325,83,620,256),
        Rectangle.FromLTRB(631,62,933,286),
        Rectangle.FromLTRB(951,63,1240,257),
        Rectangle.FromLTRB(8,387,306,595),
        Rectangle.FromLTRB(319,377,623,579),
        Rectangle.FromLTRB(633,395,934,569),
        Rectangle.FromLTRB(947,355,1245,585),
        Rectangle.FromLTRB(8,690,309,897),
        Rectangle.FromLTRB(320,696,619,907),
        Rectangle.FromLTRB(635,680,931,887),
        Rectangle.FromLTRB(942,686,1248,896),
        Rectangle.FromLTRB(10,1002,301,1210),
        Rectangle.FromLTRB(323,1003,618,1209),
        Rectangle.FromLTRB(638,1000,927,1201),
        Rectangle.FromLTRB(963,997,1227,1211)
    };
    internal static int Item(string owner,int kind){
        if(kind==0)return 12;
        if(kind==2)return owner=="deepseek"?14:15;
        if(kind!=1)return 11;
        switch(owner){
            case "gpt":return 0;case "deepseek":return 1;case "claude":return 2;
            case "gemini":return 3;case "grok":return 4;case "qwen":return 5;
            case "kimi":return 6;case "glm":return 7;case "minimax":return 8;
            case "doubao":return 9;case "intern":return 10;default:return 11;
        }
    }
    void Hold(Graphics g,int n,float x,float y,float width,float angle,float amount){
        if(amount<=.01f)return;
        var src=items[n];
        float w=width*(.87f+.13f*amount),h=w*src.Height/src.Width;
        var state=g.Save();
        g.TranslateTransform(x,y+4*(1-amount));
        g.RotateTransform(angle);
        g.PixelOffsetMode=PixelOffsetMode.HighQuality;
        if(amount>=.999f){
            g.DrawImage(handheld,new RectangleF(-w/2,-h/2,w,h),src,GraphicsUnit.Pixel);
        }else{
            using(var attr=new System.Drawing.Imaging.ImageAttributes()){
                var matrix=new System.Drawing.Imaging.ColorMatrix();
                matrix.Matrix33=amount;attr.SetColorMatrix(matrix);
                g.DrawImage(handheld,new[]{new PointF(-w/2,-h/2),new PointF(w/2,-h/2),new PointF(-w/2,h/2)},
                    src,GraphicsUnit.Pixel,attr);
            }
        }
        g.Restore(state);
    }
    static bool Room(Rendezvous r){
        return r.travel&&(r.detour||Math.Abs(r.homeA.X-r.homeB.X)>1.65f*r.cell);
    }
    internal bool ReplacesDesk(Rendezvous r){
        return atlas!=null&&Room(r)&&r.open>0&&r.visit.kind!="highfive"&&r.visit.kind!="farewell"&&(r.visit.personal||r.visit.kind!="join");
    }
    void Station(Graphics g,Rendezvous r,int i){
        if(!Room(r)||atlas==null||i==3&&!r.visit.personal)return;
        Point desk=r.Host==r.visit.from?r.homeA:r.homeB;
        float side=(desk.X-(r.a.X+r.b.X)*.5f)*200/r.cell;
        float baseline=(desk.Y-(r.a.Y+r.b.Y)*.5f)*200/r.cell;
        float reveal=i==5?r.open:Rendezvous.Ease((r.open-.5f)*2);
        float size=(i==5?105:124)*reveal;
        if(size<=1)return;
        float y=baseline+(i==5?182+(float)Math.Sin(r.age*.005)*2:229);
        g.DrawImage(atlas,new RectangleF(side-size/2,y-size,size,size),
            new RectangleF(i%3*256,i/3*256,256,256),GraphicsUnit.Pixel);
    }
    static void ObjectAt(Graphics g,int i,float x,float y,float size,string owner=null){
        if(size<.01f)return;
        var old=g.Save();
        g.TranslateTransform(x,y);g.ScaleTransform(size,size);
        g.TranslateTransform(0,-160);Token(g,i,owner);g.Restore(old);
    }
    internal void Draw(Graphics g,Rendezvous r,bool facilities,Characters art=null){
        if(r.open<=0||!r.travel)return;
        int i=Array.IndexOf(kinds,r.visit.kind);
        if(i<0)return;
        var state=g.Save();
        g.TranslateTransform((r.a.X+r.b.X+r.cell)*.5f,(r.a.Y+r.b.Y)*.5f);
        g.ScaleTransform(r.cell/200f,r.cell/200f);
        if(facilities&&r.visit.gift==0)Station(g,r,i);
        if(!r.illustrated&&!r.visit.personal&&r.meeting){
            float span=(r.b.X-r.a.X)*100/r.cell;
            int age=r.age;
            float visible=Rendezvous.Ease((age-2680)/290f)*Rendezvous.Ease((4630-age)/260f);
            if(i==0){
                float offset=Math.Abs(span)-38-17*r.Reach();
                if(handheld!=null){
                    float y=155-6*r.Reach();
                    string left=span>0?r.visit.from:r.visit.to;
                    string right=span>0?r.visit.to:r.visit.from;
                    bool stars=left=="kimi"||right=="claude";
                    Hold(g,stars?13:12,-offset,y,39,0,visible);
                    Hold(g,stars?12:13,offset,y,39,0,visible);
                }else{
                    ObjectAt(g,0,-offset,164-6*r.Reach(),visible*.8f);
                    ObjectAt(g,0,offset,164-6*r.Reach(),visible*.8f);
                }
            }else if(i==5){
                float flash=Rendezvous.Ease((age-3520)/80f)*Rendezvous.Ease((3880-age)/200f);
                ObjectAt(g,5,0,121,flash*.85f);
            }else if(i==3){
                if(facilities&&atlas!=null){
                    float size=80*visible;
                    if(size>1)g.DrawImage(atlas,new RectangleF(-size/2,225-size,size,size),
                        new RectangleF(0,256,256,256),GraphicsUnit.Pixel);
                }else if(handheld!=null)Hold(g,11,0,171,51,-3,visible);
                else ObjectAt(g,i,0,171,visible);
            }else{
                // Transfer only after both palms reach the centre.
                float toLeft=Rendezvous.Ease((3350-age)/610f),toRight=Rendezvous.Ease((age-3890)/620f);
                float edge=Math.Abs(span)-46-29*r.Reach();
                bool fish=i==2&&r.visit.from=="deepseek";
                float grip=fish&&r.visit.to=="gemini"?-6*r.Reach():0;
                float scale=i==2?(fish?1.31f:1.55f):1.19f;
                float dir=Math.Sign(span);
                float x=dir*(edge*(toRight-toLeft)+grip);
                if(r.visit.gift>0&&art!=null){
                    art.Gift(g,r.visit.from,r.visit.gift,x,154-3*r.Reach(),visible,dir*(toRight-toLeft)*6);
                }else if(handheld!=null){
                    int item=Item(r.visit.from,i);
                    float width=item==5?56:item==14?54:item==15?46:54;
                    // The giver supports one end, both hands meet, then the receiver
                    // takes the weight. Keep the sheet level while both are holding it.
                    float tilt=dir*(toRight-toLeft)*6;
                    Hold(g,item,x,154-3*r.Reach(),width,tilt,visible);
                }else ObjectAt(g,i,x,153-4*r.Reach(),visible*scale,r.visit.from);
            }
        }
        g.Restore(state);
    }
    static void Folio(Graphics g,string owner,Pen edge){
        if(owner=="qwen"){
            g.FillRectangle(Brushes.Cornsilk,-18,149,36,22);
            g.DrawRectangle(edge,-18,149,36,22);
            for(int k=-1;k<=1;k+=2){
                g.FillRectangle(Brushes.BurlyWood,k*18-2,145,4,30);
                g.DrawRectangle(edge,k*18-2,145,4,30);
            }
            g.FillRectangle(Brushes.Firebrick,-2,148,4,24);
            g.FillEllipse(Brushes.IndianRed,-4,156,8,8);
        }else if(owner=="intern"||owner=="glm"||owner=="minimax"){
            var cover=owner=="glm"?Brushes.SlateBlue:owner=="minimax"?Brushes.Coral:Brushes.SandyBrown;
            using(var tab=Characters.Round(-20,146,19,10,3)){
                g.FillPath(cover,tab);g.DrawPath(edge,tab);
            }
            g.FillRectangle(Brushes.FloralWhite,-17,149,34,17);g.DrawRectangle(edge,-17,149,34,17);
            using(var path=Characters.Round(-20,153,40,20,3)){
                g.FillPath(cover,path);g.DrawPath(edge,path);
            }
            g.FillRectangle(Brushes.White,-15,157,17,6);g.DrawLine(edge,-13,160,-1,160);
            g.FillEllipse(Brushes.Gold,10,158,6,6);
        }else{
            Brush paper=owner=="grok"?Brushes.DarkSlateBlue:owner=="kimi"?Brushes.MidnightBlue:
                owner=="gemini"?Brushes.Plum:owner=="deepseek"?Brushes.LightSkyBlue:
                owner=="doubao"?Brushes.LightPink:owner=="claude"?Brushes.Bisque:Brushes.LemonChiffon;
            using(var shape=Characters.Round(-19,147,38,27,4))
            using(var line=new Pen(owner=="grok"||owner=="kimi"?Color.Wheat:edge.Color,1.7f)){
                g.FillPath(paper,shape);g.DrawPath(edge,shape);
                g.DrawLine(line,-18,149,0,162);g.DrawLine(line,0,162,18,149);
                g.FillEllipse(owner=="grok"?Brushes.OrangeRed:owner=="kimi"?Brushes.Gold:Brushes.Crimson,-5,157,10,10);
                if(owner=="grok"){
                    g.FillPolygon(Brushes.MidnightBlue,new[]{new Point(-10,156),new Point(-2,160),new Point(0,158),new Point(2,160),new Point(10,156),new Point(6,162),new Point(0,165),new Point(-6,162)});
                }else g.FillEllipse(Brushes.White,-3,159,3,3);
            }
        }
    }
    static void Token(Graphics g,int kind,string owner){
        using(var edge=new Pen(Color.FromArgb(108,71,92),2))
        using(var gold=new SolidBrush(Color.FromArgb(255,202,91))){
            if(kind==1)Folio(g,owner,edge);
            else if(kind==2&&owner=="deepseek"){
                var tail=new[]{new Point(-9,160),new Point(-21,151),new Point(-21,169)};
                g.FillPolygon(gold,tail);g.DrawPolygon(edge,tail);
                g.FillEllipse(gold,-12,149,32,22);g.DrawEllipse(edge,-12,149,32,22);
                g.FillEllipse(Brushes.SaddleBrown,10,155,4,4);
                g.DrawArc(edge,2,153,8,14,100,160);
                g.DrawArc(edge,-8,154,6,6,-75,150);
                g.DrawArc(edge,-8,160,6,6,-75,150);
            }
            else if(kind==2){
                g.FillEllipse(gold,-14,147,28,28);g.DrawEllipse(edge,-14,147,28,28);
                for(int j=0;j<5;j++)g.FillEllipse(Brushes.SaddleBrown,(float)Math.Cos(j*1.26)*8-2,158+(float)Math.Sin(j*1.26)*8,4,4);
            }else if(kind==0){
                g.DrawEllipse(edge,6,151,12,12);g.FillPie(Brushes.Ivory,-14,137,28,32,0,180);
                g.DrawArc(edge,-14,137,28,32,0,180);g.FillEllipse(Brushes.Peru,-14,149,28,7);g.DrawEllipse(edge,-14,149,28,7);
            }else if(kind==5){
                for(int k=0;k<6;k++){double theta=k*Math.PI/3;
                    using(var stroke=new Pen(Color.Orange,2))g.DrawLine(stroke,(float)Math.Cos(theta)*6,161+(float)Math.Sin(theta)*6,(float)Math.Cos(theta)*21,161+(float)Math.Sin(theta)*21);}
            }else{
                using(var shape=Characters.Round(-19,147,38,27,4)){
                    g.FillPath(Brushes.LemonChiffon,shape);g.DrawPath(edge,shape);
                }
                for(int j=0;j<3;j++)g.DrawLine(edge,-12,154+6*j,10-j*3,154+6*j);
            }
        }
    }
}
