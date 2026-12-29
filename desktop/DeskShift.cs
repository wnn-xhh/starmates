using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Collections.Generic;

internal sealed partial class Characters {
    // The task engine owns deadlines and levels. Animation time is local and never
    // multiplied by the number of requests, even after a long inactive interval.
    static readonly string[] Roles={"gpt","deepseek","gemini","claude","grok","qwen","kimi","glm","minimax","doubao","intern"};
    static readonly Rectangle[] rects={
        R(65,25,298,358),R(381,71,708,340),R(775,19,1038,348),R(1095,67,1440,356),
        R(23,393,336,706),R(389,417,696,696),R(767,373,1038,714),R(1101,431,1436,688),
        R(15,773,350,1044),R(387,777,698,1038),R(759,735,1044,1072),R(1099,753,1434,1062),
        R(61,51,312,340),R(401,29,674,344),R(753,21,1034,358),R(1099,81,1418,340),
        R(91,383,282,710),R(421,383,662,704),R(771,403,1014,696),R(1095,391,1424,696),
        R(7,775,352,1038),R(385,743,698,1056),R(724,739,1065,1063),R(1086,753,1444,1078),
        R(61,69,326,360),R(427,47,672,382),R(751,81,1066,370),R(1119,73,1392,378),
        R(67,396,318,725),R(395,410,684,701),R(743,428,1030,697),R(1093,424,1416,699),
        R(35,753,342,1054),R(379,749,700,1054),R(739,735,1036,1056),R(1097,743,1414,1048),
        R(51,25,308,358),R(401,13,680,356),R(739,65,1066,330),R(1101,31,1424,354),
        R(15,425,350,676),R(409,381,688,708),R(743,389,1054,702),R(1125,369,1408,706),
        R(9,771,354,1046),R(373,739,700,1064),R(767,729,1054,1070),R(1111,777,1424,1034)
    };
    readonly Dictionary<string,Bitmap> shiftArt=new Dictionary<string,Bitmap>();
    readonly Dictionary<string,Bitmap> resting=new Dictionary<string,Bitmap>();
    // Six simultaneous exits are possible. Never evict a sheet while a character is
    // drawing its hands over the desk. Prune departed actors between frames.
    internal void RetireScenes(Pet[] pets,bool meeting){
        foreach(string id in Roles){
            string key="keys-"+id;
            var occupant=Array.Find(pets,p=>p.id==id&&p.level>0);
            Bitmap image;
            if((occupant==null||occupant.phase!="rest")&&resting.TryGetValue(id,out image)){
                image.Dispose();resting.Remove(id);
            }
            if(shiftArt.TryGetValue(key,out image)&&(occupant==null||occupant.finished==0)){
                if(image!=null)image.Dispose();
                shiftArt.Remove(key);
            }
            if(occupant==null)DropLayers(id);
        }
        if(!meeting&&duetSheet!=null){
            duetSheet.Dispose();duetSheet=null;duetName=null;
        }
    }
    Bitmap Asset(string key){
        Bitmap image;
        if(shiftArt.TryGetValue(key,out image))return image;
        string file=Path.Combine(Path.GetDirectoryName(deskFile),"office-"+key+".png");
        try{
            using(var source=new Bitmap(file)){
                if(key=="gestures-1"&&source.Width==1448&&source.Height==1086){
                    image=Sprite(source,"office-"+key);
                }else if(source.Width<=(key=="gestures-3"?1774:1536)&&source.Height<=1500)
                    image=source.Clone(new Rectangle(0,0,source.Width,source.Height),System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
            }
        }catch(ArgumentException){}catch(IOException){}catch(UnauthorizedAccessException){}catch(OutOfMemoryException){}
        shiftArt.Add(key,image);
        return image;
    }
    void ClearShift(){
        foreach(var image in resting.Values)image.Dispose();
        resting.Clear();
        foreach(var layer in layers.Values)layer.Dispose();
        layers.Clear();
        foreach(var image in shiftArt.Values)if(image!=null)image.Dispose();
        shiftArt.Clear();layouts=null;if(fadeLayer!=null){fadeLayer.Dispose();fadeLayer=null;}
    }
    static readonly int[,] WorkClips={{1,8,2,7},{1,8,3,4},{1,2,3,4},{1,4,8,2},{7,3,8,1},{1,3,4,5},{9,1,2,6},{8,1,2,3},{1,2,3,4},{1,3,2,6},{2,7,3,5}};
    static Rectangle R(int x,int y,int xx,int yy){return Rectangle.FromLTRB(x,y,xx,yy);}
    static float Ease(float t,float a,float b){float v=Math.Max(0,Math.Min(1,(t-a)/(b-a)));return v*v*(3-2*v);}
    static float Wave(float v){return (float)Math.Sin(v*Math.PI*2);}
    static float Bell(float t,float a,float b){return Wave(.5f*Ease(t,a,b));}
    static void Stamp(Graphics g,Bitmap image,Rectangle src,float x,float y,float w,float h,float angle=0){
        if(image==null||w<.1f||h<.1f)return;
        var m=g.Save();g.TranslateTransform(x,y);g.RotateTransform(angle);
        g.DrawImage(image,new RectangleF(-w/2,-h/2,w,h),src,GraphicsUnit.Pixel);g.Restore(m);
    }
    internal void Gift(Graphics g,string id,int slot,float x,float y,float scale,float angle){
        int i=Array.IndexOf(Roles,id);
        if(i>=0&&slot>=1&&slot<=3&&scale>0.02f)Prop(g,i*4+slot-1,x,y+18*scale,49*scale,angle);
    }
    internal void Prop(Graphics g,int idx,float x,float y,float size,float angle=0){
        var b=rects[idx];float f=size/Math.Max(b.Width,b.Height);
        Stamp(g,Asset("props-"+idx/12),b,x,y,b.Width*f,b.Height*f,angle);
    }
    static void Shine(Graphics g,float x,float y,float r,Color c){
        if(r<.25)return;
        using(var b=new SolidBrush(c))g.FillPolygon(b,new[]{new PointF(x,y-r),new PointF(x+r*.22f,y-r*.25f),new PointF(x+r*.8f,y),new PointF(x+r*.22f,y+r*.23f),new PointF(x,y+r),new PointF(x-r*.22f,y+r*.25f),new PointF(x-r*.8f,y),new PointF(x-r*.22f,y-r*.25f)});
        Dot(g,Color.White,x-r*.14f,y-r*.14f,r*.28f,r*.28f);
    }
    static void Steam(Graphics g,float x,float y,float t,Color c){
        for(int i=0;i<2;i++){
            float f=(t*.8f+.5f*i)%1,h=y-13*f,dx=Wave(f)*4;
            using(var p=new Pen(Color.FromArgb((int)(185*Bell(f,0,1)),c),1.5f))
              g.DrawBezier(p,x,h,x-5+dx,h-4,x+5+dx,h-8,x,h-12);
        }
    }
    // All distances below are measured in the 512 x 256 desk artwork, before DPI scaling.
    // The same table is used by the character gallery.
#pragma warning disable 0649
    private sealed class Layout {
        public int[] bay; // start, end, back edge, front lip, clear texture strip
        public int[][] items;
        public int pickup; // accessory index, or -1 for a permanent desk fixture or no accessory
        public int size;
        // Local outlines of fingers and items that cross in front of a screen.
        public Dictionary<string,int[]> front;
        public int[][] track; // elapsed ms, cel (row-major 3x2), offset X, offset Y, angle
    }
#pragma warning restore 0649
    Dictionary<string,Layout> layouts;
    Layout GetLayout(string id){
        if(layouts==null){
            try{
                var file=Path.Combine(Path.GetDirectoryName(deskFile),"desk-layout.json");
                layouts=new System.Web.Script.Serialization.JavaScriptSerializer()
                    .Deserialize<Dictionary<string,Layout>>(File.ReadAllText(file));
            }catch(IOException){}catch(UnauthorizedAccessException){}catch(ArgumentException){}catch(InvalidOperationException){}
            if(layouts==null)layouts=new Dictionary<string,Layout>();
        }
        Layout l;
        return layouts.TryGetValue(id,out l)&&l!=null&&l.bay!=null&&l.bay.Length==5&&
            l.size>0&&l.track!=null&&l.track.Length>1&&Array.TrueForAll(l.track,
                row=>row!=null&&row.Length==5&&row[1]>=0&&row[1]<6)&&l.items!=null&&l.items.Length==3&&
            Array.TrueForAll(l.items,row=>row!=null&&row.Length==4)?l:null;
    }

    static void Layer(Graphics g,Bitmap image,Rectangle src,RectangleF dest,float opacity){
        if(opacity<=0||image==null)return;
        if(opacity>=1){g.DrawImage(image,dest,src,GraphicsUnit.Pixel);return;}
        using(var attr=new System.Drawing.Imaging.ImageAttributes()){
            var tint=new System.Drawing.Imaging.ColorMatrix();tint.Matrix33=opacity;attr.SetColorMatrix(tint);
            g.DrawImage(image,new[]{new PointF(dest.Left,dest.Top),new PointF(dest.Right,dest.Top),
                new PointF(dest.Left,dest.Bottom)},src,GraphicsUnit.Pixel,attr);
        }
    }
    // Keep each drawing intact. The continuous part is the body's weight shift around the desk.
    struct FinishFrame {
        public Bitmap sheet;
        public int cel;
        public float x,y,angle,size;
    }
    FinishFrame GetFinish(Layout layout,int i,float t,bool rest){
        var frame=new FinishFrame();
        if(t<0)return frame;
        var track=layout.track;
        int k=0;
        float ms=t*1000;
        while(k+1<track.Length&&ms>=track[k+1][0])k++;
        var a=track[k];var b=track[Math.Min(k+1,track.Length-1)];
        float f=b[0]>a[0]?Ease(ms,a[0],b[0]):0;
        string id=Roles[i];
        frame.cel=a[1];frame.size=layout.size;
        // Only the last cel breathes during the break, which can last two minutes.
        rest=rest&&k==track.Length-1;
        if(!rest||!resting.TryGetValue(id,out frame.sheet)){
            var sheet=Asset("keys-"+id);
            if(sheet==null||sheet.Width!=1536||sheet.Height!=1024)return frame;
            if(rest){
                frame.sheet=sheet.Clone(CelRect(frame.cel),System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
                resting[id]=frame.sheet;
                shiftArt.Remove("keys-"+id);sheet.Dispose();
            }else frame.sheet=sheet;
        }
        frame.x=100+a[2]+(b[2]-a[2])*f;
        frame.y=184+a[3]+(b[3]-a[3])*f-.95f*Wave(t*.55f);
        frame.angle=a[4]+(b[4]-a[4])*f;
        return frame;
    }
    static Rectangle CelRect(int cel){return new Rectangle(cel%3*512,cel/3*512,512,512);}
    static void DrawFinish(Graphics g,FinishFrame frame,int[] outline=null){
        var state=g.Save();
        g.TranslateTransform(frame.x,frame.y);
        g.RotateTransform(frame.angle);
        float size=frame.size;
        g.TranslateTransform(-size/2,-.90f*size);
        if(outline!=null){
            using(var path=new GraphicsPath()){
                var points=new PointF[outline.Length/2];
                for(int k=0;k<points.Length;k++)points[k]=new PointF(outline[k*2]*size/512,outline[2*k+1]*size/512);
                path.AddPolygon(points);
                g.SetClip(path,CombineMode.Intersect);
            }
        }
        g.DrawImage(frame.sheet,new RectangleF(0,0,size,size),
            CelRect(frame.sheet.Width==512?0:frame.cel),GraphicsUnit.Pixel);
        g.Restore(state);
    }
    void Acting(Graphics g,Pet p,int clip,float elapsed,string fallback,long ms,float raise,DeskLayers cached=null){
        var pack=Get(p.id);Bitmap frame=null;
        if(clip>0){
            var c=GetClip(pack,"emote0"+clip);
            if(c!=null&&c.Length()>0)frame=Load(p.id,c.At((long)(1000*elapsed),c.Length()));
        }
        string[] seq;
        if(fallback=="blink"&&pack.animations!=null&&pack.animations.TryGetValue("idle",out seq)&&seq!=null&&seq.Length>0)
            frame=Load(p.id,seq[seq.Length-1]);
        if(frame==null&&pack.animations!=null&&pack.animations.TryGetValue(fallback,out seq)&&seq!=null&&seq.Length>0){
            var path=seq[(ms/115)%seq.Length];
            if(cached!=null&&clip==0&&path!=null){
                Bitmap scaled;
                if(cached.poses.TryGetValue(path,out scaled)){Blit(g,cached,scaled);return;}
                frame=Load(p.id,path);
                if(frame!=null&&cached.poses.Count<2){
                    scaled=Still(cached.width,b=>b.DrawImage(frame,20,61,160,160));
                    cached.poses.Add(path,scaled);
                    Blit(g,cached,scaled);return;
                }
            }else frame=Load(p.id,path);
        }
        if(frame==null){Intern(g,p,"",ms);return;}
        Layer(g,frame,new Rectangle(0,0,frame.Width,frame.Height),new RectangleF(20,61-raise,160,160),1);
    }
    // Restore the grain of the tabletop from a clear strip next to the equipment.
    // Keep the bevel and drawer fronts intact. No prop is placed on top of a baked-in one.
    void Surface(Graphics g,Pet p,int a,int b,int lip,int sample){
        int x=p.desk[0],y=p.desk[1];
        int top=lip-26;
        g.DrawImage(stations,new Rectangle(a,top,b-a,26),x+sample,y+top,2,26,GraphicsUnit.Pixel);
    }
    // A shallow, bevelled edge replaces the upright panel at a grazing angle.
    void ClosedLid(Graphics g,int i,int left,int right,int hinge,float opacity){
        int x=left+9,w=right-left-18,y=hinge-17;
        Color top=i==0?Color.FromArgb(251,244,255):i==1?Color.FromArgb(123,232,255):Color.FromArgb(255,165,140);
        Color rim=i==0?Color.FromArgb(139,107,171):i==1?Color.FromArgb(24,118,165):Color.FromArgb(163,50,64);
        int a=(int)(255*opacity);
        Dot(g,Color.FromArgb(a/3,48,30,60),x-6,hinge-5,w+12,10);
        using(var path=Round(x,y,w,18,7))
        using(var fill=new LinearGradientBrush(new Rectangle(x,y,w,18),Color.FromArgb(a,top),Color.FromArgb(a,rim),90f))
        using(var edge=new Pen(Color.FromArgb(a,46,28,57),2.8f))
        using(var glint=new Pen(Color.FromArgb(a,Color.White),1.8f)){
            g.FillPath(fill,path);g.DrawPath(edge,path);
            g.DrawLine(glint,x+9,y+5,x+w-9,y+5);
            g.DrawLine(edge,x+4,y+12,x+w-4,y+12);
        }
        Dot(g,Color.FromArgb(a,255,227,131),x+w-21,y+13,7,3);
    }
    void Life(Graphics g,int i,int item,Layout layout,bool lifting,float clock,bool steamOnly=false){
        int code=i*4+item;
        var placement=layout.items[item];var src=rects[code];
        float x=placement[0],bottom=placement[1],size=placement[2],angle=placement[3];
        if(code==18){if(!steamOnly)Prop(g,code,x,bottom,size,angle);return;}
        if(lifting&&item==layout.pickup)return;
        bool flat=code==20||code==29||code==30||code==42;
        float w=size*src.Width/Math.Max(src.Width,src.Height);
        float h=size*src.Height/Math.Max(src.Width,src.Height)*(flat?.55f:1);
        if(steamOnly){
            if(code==1||code==21||code==26){
                var steam=g.Save();g.TranslateTransform(x,bottom-h+8);g.ScaleTransform(2,2);
                Steam(g,0,0,clock,Color.SlateGray);g.Restore(steam);
            }
            return;
        }
        float foot=w*(flat?.94f:.68f);
        // An actual contact shadow and a softer cast shadow, with the front lip above the base.
        Dot(g,Color.FromArgb(42,47,32,53),x-w*.5f+4,bottom-6,w,10);
        Dot(g,Color.FromArgb(97,47,32,53),x-foot*.5f,bottom-5,foot,6);
        if(code==1||code==6||code==16||code==21||code==26||code==37){
            float rx=foot+9;
            Dot(g,Color.FromArgb(175,63,39,61),x-rx*.5f,bottom-5,rx,9);
            Dot(g,Color.FromArgb(215,252,217,152),x-rx*.5f,bottom-6,rx,7);
        }
        var state=g.Save();
        g.SetClip(new Rectangle(0,0,512,layout.bay[3]),CombineMode.Intersect);
        Stamp(g,Asset("props-"+code/12),src,x,bottom-h*.5f,w,h,angle);
        g.Restore(state);
    }
    GraphicsState DeskOrigin(Graphics g,Pet p,int i,float away){
        var anchor=Anchor(Get(p.id),"desk",100,195);
        float width=i==4||i==10?154:168;
        float bottom=Math.Max(216,Math.Min(227,anchor.Y+32));
        var save=g.Save();
        g.TranslateTransform(100-width/2,bottom-width/2+away*88);
        g.ScaleTransform(width/512,width/512);
        return save;
    }
    void Desk(Graphics g,Pet p,int i,Layout layout,float t,long ms,float away,bool active,bool lifting,bool still=false){
        var save=DeskOrigin(g,p,i,away);
        int x=p.desk[0],y=p.desk[1],item=Math.Max(0,Math.Min(2,p.item));
        var slot=layout.bay;
        // Separate moving objects from the stationary table before painting either one.
        var mask=g.Save();
        bool replace=i!=4||item!=2;
        if(replace)g.ExcludeClip(new Rectangle(slot[0],0,slot[1]-slot[0],slot[3]));
        if(i==2)g.ExcludeClip(new Rectangle(337,0,120,146));
        bool lid=i==0||i==1||i==8;
        if(i==5)g.ExcludeClip(new Rectangle(0,0,10,113)); // sliver from the adjacent tile
        int left=i==0?172:i==1?165:187;
        int right=i==0?368:i==1?349:356;
        int hinge=i==0?134:i==1?132:131;
        float fold=lid?Ease(t,.22f,.96f):0;
        if(fold>0)g.ExcludeClip(new Rectangle(left,0,right-left,hinge));
        if(i==0&&lifting)g.ExcludeClip(new Rectangle(54,0,110,129));
        if(i==3&&lifting)g.ExcludeClip(new Rectangle(340,82,57,38));
        if(i==5&&lifting)g.ExcludeClip(new Rectangle(9,0,168,121));
        g.DrawImage(stations,new Rectangle(0,0,512,256),x,y,512,256,GraphicsUnit.Pixel);
        g.Restore(mask);
        if(replace&&i!=2){
            // Only copy the horizontal plane. Never stretch monitor or headset pixels into the back edge.
            int start=slot[2]-1, h=slot[3]-start;
            g.DrawImage(stations,new Rectangle(slot[0],start,slot[1]-slot[0],h),x+slot[4],y+start,2,h,GraphicsUnit.Pixel);
        }
        if(i==2){
            // Bring the third display inboard, leaving a clear ledge beside its stand.
            g.DrawImage(stations,new Rectangle(337,132,151,20),x+311,y+132,11,20,GraphicsUnit.Pixel);
            var panel=g.Save();
            g.ExcludeClip(new Rectangle(392,101,27,48)); // keep the old controller off the screen stand
            g.DrawImage(stations,new Rectangle(337,0,80,146),x+337,y,120,146,GraphicsUnit.Pixel);
            g.Restore(panel);
            using(var edge=new Pen(Color.FromArgb(255,163,223),2))
                g.DrawLine(edge,410,147,477,147);
        }
        if(fold>0){
            Surface(g,p,left,right,hinge,slot[4]);
            float h=hinge*(float)Math.Cos(fold*Math.PI*.5);
            float closed=Ease(fold,.69f,.91f);
            if(closed<1)Layer(g,stations,R(x+left,y,x+right,y+hinge),new RectangleF(left,hinge-h,right-left,h),1-closed);
            if(closed>0)ClosedLid(g,i,left,right,hinge,closed);
        }
        if(lifting&&(i==0||i==3||i==5)){
            // The new cels contain fingers and the held object. Keep its stand on the table.
            if(i==0)Surface(g,p,54,164,129,slot[4]);
            if(i==3){
                Dot(g,Color.FromArgb(76,39,29),334,112,62,13);
                Dot(g,Color.FromArgb(255,240,215),336,113,58,10);
                Dot(g,Color.FromArgb(222,165,95),349,115,32,5);
            }
        }
        if(active)DeviceLights(g,p.id,ms/2100.0);
        if(i==7&&t>2)for(int j=0;j<3;j++)Shine(g,146+110*j,166,14*Bell(t,2.1f+j*.28f,2.5f+j*.28f),Color.MediumPurple);
        Life(g,i,item,layout,lifting,ms/1000f);
        if(!still)Life(g,i,item,layout,lifting,ms/1000f,true);
        g.Restore(save);
    }
    // Store transparent layers at the actual output resolution. Only use this path
    // for an upright, stationary desk. Travel, intro and folding remain continuous.
    sealed class DeskLayers : IDisposable {
        internal int width,level,item;
        internal bool rest,lifting;
        internal Bitmap back,front;
        internal readonly Dictionary<string,Bitmap> poses=new Dictionary<string,Bitmap>();
        public void Dispose(){
            if(back!=null)back.Dispose();
            if(front!=null)front.Dispose();
            foreach(var pose in poses.Values)pose.Dispose();
        }
    }
    readonly Dictionary<string,DeskLayers> layers=new Dictionary<string,DeskLayers>();
    void DropLayers(string id){
        DeskLayers old;
        if(layers.TryGetValue(id,out old)){layers.Remove(id);old.Dispose();}
    }
    static Bitmap Still(int width,Action<Graphics> paint){
        var b=new Bitmap(width+2*((width+9)/10),(width*5+3)/4,System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
        try{
            using(var g=Graphics.FromImage(b)){
                g.SmoothingMode=SmoothingMode.AntiAlias;
                g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                g.TranslateTransform((width+9)/10,0);
                g.ScaleTransform(width/200f,width/200f);
                paint(g);
            }
            return b;
        }catch{b.Dispose();throw;}
    }
    DeskLayers Stationary(Graphics g,Pet p,int i,Layout layout,bool rest,bool lifting){
        float[] m;
        using(var transform=g.Transform)m=transform.Elements;
        int width=(int)Math.Round(200*m[0]);
        if(width<=0||width>640||m[0]!=m[3]||m[1]!=0||m[2]!=0||
           Math.Abs(width-200*m[0])>.001||m[4]!=Math.Round(m[4])||m[5]!=Math.Round(m[5]))return null;
        DeskLayers saved;
        if(layers.TryGetValue(p.id,out saved)&&saved.width==width&&saved.level==p.level&&saved.item==p.item&&
           saved.rest==rest&&saved.lifting==lifting)return saved;
        DropLayers(p.id);
        saved=new DeskLayers{width=width,level=p.level,item=p.item,rest=rest,lifting=lifting};
        try{
            if(!rest&&p.level==4&&p.id!="grok")saved.back=Still(width,b=>companions.Behind(b,p.id));
            saved.front=Still(width,delegate(Graphics b){
                if(!rest&&p.level>1)companions.Devices(b,p.id,p.level);
                Desk(b,p,i,layout,rest?5:-1,0,0,false,lifting,true);
            });
            layers.Add(p.id,saved);
            return saved;
        }catch{saved.Dispose();throw;}
    }
    static void Blit(Graphics g,DeskLayers saved,Bitmap image){
        var state=g.Save();
        int x,y;
        using(var m=g.Transform){x=(int)m.OffsetX;y=(int)m.OffsetY;}
        g.ResetTransform();
        g.DrawImageUnscaled(image,x-((saved.width+9)/10),y);
        g.Restore(state);
    }
    // The scenery and side screens dim on separate beats; their silhouettes stay rigid.
    Bitmap fadeLayer;
    void Scenery(Graphics g,Pet p,float fade,bool background){
        if(fade>=1)return;
        if(fade<=0){
            if(background)companions.Behind(g,p.id);else companions.Devices(g,p.id,p.level);
            return;
        }
        if(fadeLayer==null)fadeLayer=new Bitmap(400,460,System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
        using(var buffer=Graphics.FromImage(fadeLayer)){
            buffer.Clear(Color.Transparent);
            buffer.SmoothingMode=SmoothingMode.AntiAlias;
            buffer.InterpolationMode=InterpolationMode.HighQualityBicubic;
            buffer.ScaleTransform(2,2);
            if(background)companions.Behind(buffer,p.id);else companions.Devices(buffer,p.id,p.level);
        }
        Layer(g,fadeLayer,new Rectangle(0,0,400,460),new RectangleF(0,(background?-6:9)*fade,200,230),1-fade);
    }
    bool DrawShift(Graphics g,Pet p,long ms,long now,bool quiet,bool empty=false,long flight=-1){
        int i=Array.IndexOf(Roles,p.id);
        if(i<0||Get(p.id)==null||p.desk==null||p.desk.Length!=2||p.level<1||p.level>4)return false;
        var layout=GetLayout(p.id);
        if(layout==null||!LoadStations())return false;
        bool work=p.status=="work", active=work&&!quiet;
        float t=p.finished>0&&now>=p.finished?(now-p.finished)/1000f:-1;
        float t0=Math.Max(0,(now-p.changed)/1000f);
        float off=t<0?0:Ease(now-p.leave,-650,0);
        if(t>=0&&quiet)t=5;
        bool rest=p.phase=="rest"&&t>=4.4f;
        var frame=empty||off>=.38f?new FinishFrame():GetFinish(layout,i,t,rest);
        bool drawn=!empty&&frame.sheet!=null&&off<.38f;
        bool nap=drawn&&i==10&&frame.cel==5;
        int level=p.level;
        // Wind down from the current helper phase rather than resetting its patrol.
        long clock=quiet||(!work&&t<0)?0:t<0?ms:ms-(long)(760*(t-.82f*(1-Math.Exp(-t/.82f))));
        clock=Math.Max(0,clock);
        companions.WingTime=(int)(clock%6000);
        companions.Prepare(Path.GetDirectoryName(deskFile),p.id,level);
        var cached=!empty&&(t<0||rest&&off==0)?Stationary(g,p,i,layout,rest,drawn&&frame.cel>=2):null;
        if(cached!=null&&cached.back!=null)Blit(g,cached,cached.back);
        else if(!empty&&level==4)Scenery(g,p,Ease(t,.16f,1.18f),true);
        var body=g.Save();
        g.SetClip(new Rectangle(0,0,200,off>0?230:202),CombineMode.Intersect);
        if(!empty&&t<0){
            int clip=active&&t0<1.14f?WorkClips[i,level-1]:0;
            var captain=active&&flight>=0?ScoutPose(p,flight):null;
            if(captain!=null){
                float age=flight/1000f;
                float lift=2.6f*Bell(age,.1f,1.38f)+1.4f*Bell(age,1.5f,4.85f);
                Layer(g,captain,new Rectangle(0,0,captain.Width,captain.Height),new RectangleF(20,61-lift,160,160),1);
            }else if(active&&p.signalClip>0){
                // Play the member's own reaction once, pause to ponder, then
                // try again. No continuous fast emote loop during long requests.
                bool retry=p.action=="reconnect",error=p.action=="error";
                float age=(float)(Math.Max(0,now-p.signalAt)% (retry?4200:6800))/1000f;
                float lift=error?5*Bell(age,0,.52f):2*Bell(age,0,1.6f);
                Acting(g,p,age<1.8f?p.signalClip:0,age*.68f,"wait",ms,lift,age<1.8f?null:cached);
            }else Acting(g,p,clip,t0,work?"type_normal":"wait",ms,clip==0?0:2*Bell(t0,0,1.12f),cached);
        }else if(!empty&&!drawn){
            Acting(g,p,0,0,"idle",clock,0);
        }else if(!empty&&!nap)DrawFinish(g,frame);
        g.Restore(body);
        if(cached!=null){
            Blit(g,cached,cached.front);
            var save=DeskOrigin(g,p,i,0);
            if(active)DeviceLights(g,p.id,clock/2100.0);
            Life(g,i,Math.Max(0,Math.Min(2,p.item)),layout,cached.lifting,clock/1000f,true);
            g.Restore(save);
        }else{
            if(!empty&&level>1)Scenery(g,p,Ease(t,.07f,.78f),false);
            Desk(g,p,i,layout,t,clock,off,active,drawn&&frame.cel>=2);
        }
        int[] outline;
        if(nap)DrawFinish(g,frame);
        else if(drawn&&layout.front!=null&&layout.front.TryGetValue(frame.cel.ToString(),out outline)&&outline!=null&&outline.Length>=6)
            DrawFinish(g,frame,outline);
        if(!empty&&off<1){
            var m=g.Save();
            g.SetClip(new Rectangle(0,0,200,229),CombineMode.Intersect);
            g.TranslateTransform(0,off*60);
            companions.Front(g,p.id,level,clock,active||(!quiet&&t>=0),flight);
            g.Restore(m);
        }
        return true;
    }
}
