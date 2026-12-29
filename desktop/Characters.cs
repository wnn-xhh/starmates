using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Collections.Generic;
using System.Web.Script.Serialization;

// Optional data-only role packs. The built-in art is drawn locally without a font or image dependency.
internal sealed partial class Characters {
#pragma warning disable 0649 // Deserialized role metadata
    private sealed class Pack {
        public int schemaVersion;
        public string id, version, minEngineVersion;
        public Dictionary<string,float[]> anchors;
        public Dictionary<string,string[]> animations;
        public Dictionary<string,string> parts;
        public Dictionary<string,Clip> clips;
        public Dictionary<string,string> bindings;
        public string[] ambient;
    }
    private sealed class Clip {
        public string[] frames;
        public int[] ms;
        public int Length(){
            if(frames==null||ms==null||frames.Length!=ms.Length||ms.Length>128)return 0;
            int total=0;
            foreach(int duration in ms){
                if(duration<20||duration>10000)return 0;
                total+=duration;
            }
            return total;
        }
        public string At(long elapsed,int duration){
            int t=(int)(elapsed%duration);
            for(int i=0;i<frames.Length;i++){
                if(t<ms[i])return frames[i];
                t-=ms[i];
            }
            return frames[0];
        }
    }
#pragma warning restore 0649
    private sealed class Playback {
        public string key,ambient;
        public long serial,started,nextBreak;
        public int last=-1;
    }
    internal sealed class Tap {
        internal string key,line;
        internal long start,until;
    }
    private sealed class Deck {
        private readonly List<int> remaining=new List<int>();
        private int last=-1,size;
        internal int Pick(int count,Random rng){
            if(remaining.Count==0||size!=count){
                remaining.Clear();
                size=count;
                for(int i=0;i<count;i++)remaining.Add(i);
                // Keep the last card out of the first draw of the new round.
                if(last>=0&&last<count){
                    remaining[last]=count-1;
                    remaining[count-1]=last;
                }
            }
            int limit=remaining.Count;
            if(limit==count&&last>=0&&last<count&&count>1)limit--;
            int index=rng.Next(limit);
            last=remaining[index];
            remaining.RemoveAt(index);
            return last;
        }
    }
    private readonly Dictionary<string,Deck> decks=new Dictionary<string,Deck>();
    private readonly Dictionary<string,Playback> players=new Dictionary<string,Playback>();
    private readonly Random random=new Random();
    private readonly Dictionary<string,Pack> packs=new Dictionary<string,Pack>();
    private readonly Dictionary<string,Bitmap> images=new Dictionary<string,Bitmap>();
    private readonly Queue<string> order=new Queue<string>();
    private long bytes;
    private readonly string root=PackRoot();
    private readonly string deskFile=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"app","public","workstations.png");
    internal string SharedPath {get{return Path.Combine(Path.GetDirectoryName(deskFile),"office-shared.png");}}
    private Bitmap stations;
    private readonly DeskHelpers companions=new DeskHelpers();
    private bool triedStations;
    private static string PackRoot(){
        string dir=AppDomain.CurrentDomain.BaseDirectory;
        string local=Path.Combine(dir,"characters");
        if(File.Exists(Path.Combine(dir,"preview.flag"))&&Directory.Exists(local))return local;
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"StarMates","characters");
    }
    private static readonly Color ink=Color.FromArgb(48,45,80);
    public void Reset(){
        if(duetSheet!=null)duetSheet.Dispose();
        duetSheet=null;duetName=null;
        companions.Dispose();ClearShift();
        if(stations!=null)stations.Dispose();
        stations=null;triedStations=false;
        foreach(var bmp in images.Values)if(bmp!=null)bmp.Dispose();
        players.Clear();decks.Clear();packs.Clear();images.Clear();order.Clear();bytes=0;
    }
    private static bool Plain(string path){return (File.GetAttributes(path)&FileAttributes.ReparsePoint)==0;}
    private Pack Get(string id){
        Pack pack;
        if(packs.TryGetValue(id,out pack))return pack;
        string folder=Path.Combine(root,id),file=Path.Combine(folder,"manifest.json");
        try{
            if(File.Exists(file)&&Plain(root)&&Plain(folder)&&Plain(file)&&new FileInfo(file).Length<65536){
                pack=new JavaScriptSerializer().Deserialize<Pack>(File.ReadAllText(file));
                if(pack.schemaVersion!=1||pack.id!=id||(!String.IsNullOrEmpty(pack.minEngineVersion)&&new Version(pack.minEngineVersion)>new Version(2,0,0)))pack=null;
                if(pack!=null)UseLiveFinish(pack);
            }
        }catch{pack=null;}
        packs[id]=pack;return pack;
    }
    // The 2.1.0 ZIP also embeds a whole desk in the close clips. During an idle
    // break that animation would pop a second, smaller workstation into view.
    static void UseLiveFinish(Pack pack){
        if(pack.version!="2.1.0"||pack.clips==null)return;
        Predicate<string> baked=delegate(string key){
            var c=GetClip(pack,key);
            return c!=null&&key.StartsWith("close",StringComparison.Ordinal)&&c.frames!=null&&
                c.frames.Length>0&&c.frames[0]!=null&&c.frames[0].StartsWith("shift/",StringComparison.Ordinal);
        };
        if(pack.ambient!=null)pack.ambient=Array.FindAll(pack.ambient,k=>!baked(k));
        if(pack.bindings==null)return;
        foreach(var pair in new List<KeyValuePair<string,string>>(pack.bindings)){
            if(!baked(pair.Value))continue;
            string key=pair.Key=="tea"?"emote02":pair.Key=="snack"?"emote02":pair.Key=="stretch"?"emote09":null;
            if(key!=null&&GetClip(pack,key)!=null)pack.bindings[pair.Key]=key;
            else pack.bindings.Remove(pair.Key);
        }
    }
    private Dictionary<string,int[]> mattes;
    // Remove the pale backing once, before scaling or caching. A fixed black
    // point per clip keeps translucent edges from pulsing between poses.
    private Bitmap Sprite(Bitmap source,string key){
        if(mattes==null){
            try{
                string file=Path.Combine(Path.GetDirectoryName(deskFile),"sprite-mattes.json");
                mattes=new JavaScriptSerializer().Deserialize<Dictionary<string,int[]>>(File.ReadAllText(file));
            }catch(IOException){}catch(UnauthorizedAccessException){}catch(ArgumentException){}catch(InvalidOperationException){}
            if(mattes==null)mattes=new Dictionary<string,int[]>();
        }
        int[] spec;
        var bounds=new Rectangle(Point.Empty,source.Size);
        if(!mattes.TryGetValue(key,out spec)||spec==null||spec.Length!=3||
           spec[0]!=source.Width||spec[1]!=source.Height||spec[2]<=0||spec[2]>=246)
            return source.Clone(bounds,PixelFormat.Format32bppPArgb);
        var image=new Bitmap(source.Width,source.Height,PixelFormat.Format32bppPArgb);
        try{
            using(var g=Graphics.FromImage(image))
            using(var attr=new ImageAttributes()){
                var matrix=new ColorMatrix();
                // The painted interiors in these frames reach 246–254, not always 255.
                matrix.Matrix33=255f/(246-spec[2]);
                matrix.Matrix43=-spec[2]/(246f-spec[2]);
                attr.SetColorMatrix(matrix);
                g.DrawImage(source,bounds,0,0,bounds.Width,bounds.Height,GraphicsUnit.Pixel,attr);
            }
            return image;
        }catch{image.Dispose();throw;}
    }
    private Bitmap Load(string id,string rel){
        if(String.IsNullOrEmpty(rel)||!rel.EndsWith(".png",StringComparison.OrdinalIgnoreCase)||rel.Length>200||rel.Contains("..")||rel.Contains(":")||Path.IsPathRooted(rel))return null;
        string folder=Path.Combine(root,id),file=Path.Combine(folder,rel);
        Bitmap bmp;
        if(images.TryGetValue(file,out bmp))return bmp;
        try{
            string part=folder;
            foreach(string name in rel.Split('/','\\')){
                part=Path.Combine(part,name);
                if(!Plain(part))return null;
            }
            using(var stream=File.OpenRead(file)){
                byte[] head=new byte[24];
                if(stream.Length>8388608||stream.Read(head,0,24)!=24||head[0]!=137||head[1]!=80||head[2]!=78||head[3]!=71)return null;
                for(int i=16;i<=20;i+=4)if(head[i]!=0||head[i+1]!=0||head[i+2]*256+head[i+3]>1024)return null;
                stream.Position=0;
                using(var temp=new Bitmap(stream)){
                    var path=rel.Replace('\\','/');
                    bmp=path.StartsWith("motion/",StringComparison.Ordinal)
                        ?Sprite(temp,id+"/"+path.Substring(0,path.LastIndexOf('/'))):new Bitmap(temp);
                }
            }
            bytes+=bmp.Width*bmp.Height*4;
        }catch{bmp=null;}
        images[file]=bmp;order.Enqueue(file);
        while(bytes>33554432||order.Count>96){
            string key=order.Dequeue();var old=images[key];images.Remove(key);
            if(old!=null){bytes-=old.Width*old.Height*4;old.Dispose();}
        }
        return bmp;
    }
    private static PointF Anchor(Pack pack,string key,float x,float y){
        float[] pair;
        if(pack!=null&&pack.anchors!=null&&pack.anchors.TryGetValue(key,out pair)&&pair!=null&&pair.Length==2&&pair[0]>=0&&pair[0]<=1&&pair[1]>=0&&pair[1]<=1)
            return new PointF(20+160*pair[0],66+160*pair[1]);
        return new PointF(x,y);
    }
    private static Clip GetClip(Pack pack,string key){
        Clip clip;
        return pack!=null&&pack.clips!=null&&key!=null&&pack.clips.TryGetValue(key,out clip)?clip:null;
    }
    internal Tap BeginTap(Pet pet,long now){
        if(pet.tapLines==null||pet.tapLines.Length==0)
            return new Tap{start=now,until=now+3200,line=pet.count>0?"忙着呢，等我一下！":"今天也一起加油呀。"};
        Deck deck;
        if(!decks.TryGetValue(pet.id,out deck))decks[pet.id]=deck=new Deck();
        int index=deck.Pick(pet.tapLines.Length,random);
        string key="emote"+(index+1).ToString("D2");
        var clip=GetClip(Get(pet.id),key);
        int length=clip==null?0:clip.Length();
        // Finish a whole number of loops and leave time to read the line.
        int duration=length>0&&length<=8000?length*((3200+length-1)/length):3200;
        return new Tap{key=key,line=pet.tapLines[index],start=now,until=now+duration};
    }
    // A tap follows the member, independent of the current task or its serial number.
    private Bitmap TapPose(Pack pack,Pet pet,Tap tap,long now){
        var clip=GetClip(pack,tap.key);
        int length=clip==null?0:clip.Length();
        return length==0?null:Load(pet.id,clip.At(Math.Max(0,now-tap.start),length));
    }
    // Resolve per-event time from the desktop clock. Repeated SSE snapshots keep their phase.
    private Bitmap Motion(Pack pack,Pet pet,string action,long now,string mode){
        if(pack==null||pack.clips==null)return null;
        string key=String.IsNullOrEmpty(action)?pet.status:action;
        if(String.IsNullOrEmpty(key))return null;
        Playback state;
        if(!players.TryGetValue(pet.id,out state))players[pet.id]=state=new Playback();
        if(state.key!=key||state.serial!=pet.serial||state.started>now){
            state.key=key;state.serial=pet.serial;state.started=now;
            state.nextBreak=now+random.Next(4200,8500);
            state.ambient=null;
        }
        string target=key;
        bool resting=key=="idle"&&pet.count==0&&pack.ambient!=null&&pack.ambient.Length>0;
        if(resting){
            if(mode=="quiet"||now<state.nextBreak)return null;
            if(state.ambient==null){
                int n=pack.ambient.Length;
                state.last=state.last<0||n==1?random.Next(n):(state.last+random.Next(1,n))%n;
                state.ambient=pack.ambient[state.last];state.started=now;
            }
            target=state.ambient;
        }else if(pack.bindings!=null&&pack.bindings.ContainsKey(key)){
            target=pack.bindings[key];
        }
        if(pet.signalClip>0&&key==pet.action&&mode!="quiet")target="emote0"+pet.signalClip;
        if(key=="busy"&&mode!="quiet"&&pet.status=="work"){
            string pose=DeskHelpers.UpgradePose(pet.id,pet.active>0?pet.active:pet.count);
            var intro=GetClip(pack,pose);
            // Play a single reaction, then get back to typing without speeding up.
            if(intro!=null&&intro.Length()>0){
                if(now-state.started>=intro.Length())return null;
                target=pose;
            }
        }
        var clip=GetClip(pack,target);
        int duration=clip==null?0:clip.Length();
        long elapsed=now-state.started;
        if(resting&&elapsed>=duration){
            state.ambient=null;
            state.nextBreak=now+(mode=="playful"?random.Next(3500,7500):random.Next(9500,15500));
            return null;
        }
        if(pet.signalClip>0&&key==pet.action)elapsed=elapsed*2/3;
        return duration==0?null:Load(pet.id,clip.At(elapsed,duration));
    }
    private bool Packed(Graphics g,Pack pack,Pet p,string action,long ms,double stride=-1){
        if(pack==null)return false;
        string fallback=p.status=="work"?"type_normal":p.status;
        string[] frames;
        if(pack.animations!=null)foreach(string key in new string[]{action,fallback,"idle"}){
            if(!String.IsNullOrEmpty(key)&&pack.animations.TryGetValue(key,out frames)&&frames!=null&&frames.Length>0){
                long tick=key=="walk"&&stride>=0?(long)Math.Floor(stride+0.5):ms/115;
                var frame=Load(p.id,frames[tick%frames.Length]);
                if(frame!=null){g.DrawImage(frame,20,66,160,160);return true;}
            }
        }
        if(pack.parts==null)return false;
        string path;
        if(!pack.parts.TryGetValue("body",out path)||Load(p.id,path)==null)return false;
        float breath=(float)Math.Sin(ms/470.0)*2;
        foreach(var key in new string[]{"hair_back","tail","body","head","ears",ms%3500<170?"eyes_blink":"eyes_open"}){
            if(!pack.parts.TryGetValue(key,out path))continue;
            var image=Load(p.id,path);
            if(image!=null)g.DrawImage(image,20,66+(key=="body"?0:breath),160,160);
        }
        return true;
    }
    internal static GraphicsPath Round(float x,float y,float w,float h,float radius){
        var path=new GraphicsPath();
        float d=radius*2;
        path.AddArc(x,y,d,d,180,90);path.AddArc(x+w-d,y,d,d,270,90);
        path.AddArc(x+w-d,y+h-d,d,d,0,90);path.AddArc(x,y+h-d,d,d,90,90);path.CloseFigure();
        return path;
    }
    private static void Box(Graphics g,Color color,float x,float y,float w,float h,float r){
        using(var path=Round(x,y,w,h,r))
        using(var brush=new SolidBrush(color))
        using(var pen=new Pen(ink,2.6f)){
            g.FillPath(brush,path);g.DrawPath(pen,path);
        }
    }
    private static void Shape(Graphics g,Color c,params Point[] points){
        using(var brush=new SolidBrush(c))
        using(var pen=new Pen(ink,2.4f){LineJoin=LineJoin.Round}){
            g.FillPolygon(brush,points);g.DrawPolygon(pen,points);
        }
    }
    private static void Dot(Graphics g,Color c,float x,float y,float w,float h){
        using(var brush=new SolidBrush(c))g.FillEllipse(brush,x,y,w,h);
    }
    private static void Intern(Graphics g,Pet p,string action,long ms){
        Color c=ColorTranslator.FromHtml(p.color);
        Color light=Color.FromArgb(110+c.R/2,110+c.G/2,110+c.B/2);
        Color cream=Color.FromArgb(255,244,229);
        bool sleep=action=="sleep",work=p.status=="work",happy=action=="done"||action=="highfive"||action=="tap"||action=="crown";
        int step=action=="walk"?(int)(Math.Sin(ms/120.0)*6):0;
        int breath=(int)Math.Round(Math.Sin(ms/470.0)*2);
        Box(g,ink,74,199+step,20,24,8);Box(g,ink,106,199-step,20,24,8);
        Box(g,c,65,143,70,63,21);
        Box(g,cream,83,151,34,47,10);
        Box(g,Color.FromArgb(255,190,81),92,173,16,14,3);
        int lift=happy||action=="drag"||action=="stretch"?24:work?(int)(Math.Sin(ms/86.0)*4):0;
        for(int j=0;j<2;j++){
            int x=j==0?51:124,off=lift*(work&&!happy&&j==0?-1:1);
            Box(g,light,x,156-off,25,34,12);
            Box(g,cream,x+2,172-off,21,19,9);
        }
        var state=g.Save();
        g.TranslateTransform(0,breath+(sleep?13:0));
        if(action=="drag"||action=="tap"){g.TranslateTransform(100,142);g.RotateTransform((float)Math.Sin(ms/150.0)*9);g.TranslateTransform(-100,-142);}
        switch(p.id){
            case "gemini":
                Shape(g,c,new Point(53,114),new Point(53,65),new Point(88,85));
                Shape(g,c,new Point(112,85),new Point(147,65),new Point(147,114));break;
            case "deepseek":
                Shape(g,c,new Point(100,84),new Point(81,77),new Point(74,63),new Point(91,66),new Point(100,74),new Point(109,66),new Point(126,63),new Point(119,77));break;
            case "glm":case "doubao":
                Box(g,c,48,67,31,34,15);Box(g,c,121,67,31,34,15);break;
            case "kimi":case "qwen":
                Shape(g,Color.Gold,new Point(73,96),new Point(46,89),new Point(49,64),new Point(82,84));break;
            case "grok":
                Shape(g,c,new Point(57,105),new Point(58,67),new Point(89,84),new Point(116,65),new Point(126,96));break;
        }
        // Tinted hood, small hair tufts, oversized headphones and a tiny enamel pin.
        using(var path=Round(46,77,108,86,39))
        using(var paint=new LinearGradientBrush(new Point(0,77),new Point(0,163),light,c))
        using(var pen=new Pen(ink,3)){
            g.FillPath(paint,path);g.DrawPath(pen,path);
            if(p.id=="gpt"||p.id=="intern")g.DrawBezier(pen,98,79,96,67,120,60,118,72);
        }
        if(p.id=="claude"||p.id=="minimax"){
            Box(g,p.id=="claude"?c:cream,56,68,88,24,12);
            Box(g,light,61,85,77,10,5);
        }
        Box(g,cream,55,102,90,59,28);
        Shape(g,c,new Point(52,123),new Point(60,94),new Point(96,86),new Point(133,91),new Point(146,122),new Point(117,108),new Point(122,117),new Point(99,107),new Point(84,119),new Point(85,108));
        Dot(g,Color.FromArgb(195,255,255,255),72,86,13,5);
        Dot(g,Color.White,88,85,5,4);
        for(int i=0;i<2;i++){
            int x=i==0?78:121;
            Box(g,c,i==0?41:142,119,17,28,8);
            Dot(g,Color.FromArgb(255,187,171),x-8,138,16,7);
            if(sleep||happy||ms%3700<160){
                using(var pen=new Pen(ink,3))g.DrawArc(pen,x-6,129,12,8,happy?185:5,170);
            }else{
                Dot(g,ink,x-6,122,13,17);Dot(g,c,x-4,132,9,6);Dot(g,Color.White,x-4,123,5,5);
            }
        }
        using(var pen=new Pen(ink,2.5f))g.DrawArc(pen,95,137,10,7,action=="error"?180:0,180);
        var pin=g.Save();g.TranslateTransform(136,102);g.RotateTransform(18);
        Box(g,Color.FromArgb(255,196,76),-10,-7,20,14,5);g.Restore(pin);
        g.Restore(state);
    }
    // One stable desk per member. The character animates behind it, independently of task count.
    private bool LoadStations(){
        if(!triedStations){
            triedStations=true;
            try{
                using(var atlas=new Bitmap(deskFile)){
                    if(atlas.Width==1536&&atlas.Height==1024)
                        stations=atlas.Clone(new Rectangle(0,0,1536,1024),System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
                }
            }catch(ArgumentException){}catch(IOException){}catch(UnauthorizedAccessException){}catch(OutOfMemoryException){}
        }
        return stations!=null;
    }
    private void Workstation(Graphics g,Pet p,PointF anchor,long ms,bool animate){
        LoadStations();
        var tile=p.desk;
        if(stations==null){
            // Keep the pet usable even if an installation is missing the artwork.
            Box(g,ColorTranslator.FromHtml(p.color),26,186,148,36,9);
            Box(g,Color.White,23,181,154,9,4);
            return;
        }
        int x=1024,y=768; // Spare cloud desk for an unknown member.
        if(tile!=null&&tile.Length==2&&tile[0]>=0&&tile[0]<=1024&&tile[1]>=0&&tile[1]<=768){
            x=tile[0];y=tile[1];
        }
        var state=g.Save();
        float width=p.id=="intern"||p.id=="grok"?154:168;
        float center=Math.Max(width/2,Math.Min(200-width/2,anchor.X));
        float bottom=Math.Max(216,Math.Min(227,anchor.Y+32));
        g.TranslateTransform(center-width/2,bottom-width/2);
        g.ScaleTransform(width/512,width/512);
        g.DrawImage(stations,new Rectangle(0,0,512,256),x,y,512,256,GraphicsUnit.Pixel);
        if(animate)DeviceLights(g,p.id,ms/2100.0);
        g.Restore(state);
    }
    // Coordinates are local to the illustrated tile. Keep effects off the face and name badge.
    private static void DeviceLights(Graphics g,string id,double time){
        float t=(float)(time%1);
        float pulse=(float)Math.Sin(t*Math.PI);
        Color light=Color.FromArgb((int)(225*pulse),255,255,247);
        switch(id){
            case "claude":
                using(var pen=new Pen(light,5)){
                    float steam=91-t*39;
                    g.DrawBezier(pen,363,steam,344,steam-12,382,steam-18,362,steam-35);
                }
                break;
            case "deepseek":
                using(var pen=new Pen(light,4)){
                    g.DrawEllipse(pen,201+t*10,201-t*35,12,12);
                    g.DrawEllipse(pen,307-t*8,207-t*39,8,8);
                }
                break;
            case "grok":
                Dot(g,light,387,101-46*t,10,13);
                break;
            case "qwen":
                using(var pen=new Pen(light,6))
                    for(int i=0;i<3;i++)g.DrawLine(pen,215,75+i*11,215+56*Math.Max(0,Math.Min(1,t*4-i)),75+i*11);
                break;
            case "glm":
                Dot(g,light,219+67*t,119,18,6);
                break;
            case "minimax":
                Dot(g,Color.FromArgb(130+(int)(125*pulse),255,53,51),123,83,13,13);
                break;
            case "doubao":
                using(var pen=new Pen(light,6)){
                    for(int i=0;i<5;i++){
                        float h=6+16*(float)Math.Abs(Math.Sin(time*10+i*1.5));
                        g.DrawLine(pen,233+i*12,194-h/2,233+i*12,194+h/2);
                    }
                }
                break;
            default:
                int x=268,y=95;
                if(id=="gemini"){x=140+131*((int)time%3);y=80;}
                else if(id=="kimi"){x=424;y=52;}
                else if(id=="intern"){x=260;y=168;}
                float r=pulse*17;
                using(var pen=new Pen(light,5)){
                    g.DrawLine(pen,x-r,y,x+r,y);g.DrawLine(pen,x,y-r,x,y+r);
                }
                break;
        }
    }
    static void DrawCrown(Graphics g,Pack pack){
            var pt=Anchor(pack,"crown",100,77);var state=g.Save();
            g.TranslateTransform(pt.X,pt.Y);g.RotateTransform(-9);
            Shape(g,Color.FromArgb(255,199,65),new Point(-18,4),new Point(-23,-18),new Point(-10,-10),new Point(0,-24),new Point(10,-10),new Point(23,-18),new Point(18,4));
            Dot(g,Color.White,-3,-10,6,6);g.Restore(state);
    }
    // Draw the status in the space beside the hair, below the speech balloon.
    // Use the same local animation clock as the desk so pausing freezes both.
    private Bitmap ScoutPose(Pet p,long elapsed){
        var pack=Get(p.id);
        foreach(var cue in p.scout){
            if(elapsed<cue[0]){
                var clip=GetClip(pack,"emote0"+cue[1]);
                if(clip==null||clip.frames==null||clip.frames.Length<cue[2])return null;
                return Load(p.id,clip.frames[cue[2]-1]);
            }
            elapsed-=cue[0];
        }
        return null;
    }
    private static void DrawSignal(Graphics g,string action,long ms,bool scout){
        if(action!="thinking"&&action!="reconnect"&&action!="error")return;
        bool thought=action=="thinking",retry=action=="reconnect";
        Color accent=scout?Color.FromArgb(125,83,172):thought?Color.FromArgb(132,98,231):retry?Color.FromArgb(31,154,198):Color.FromArgb(227,83,110);
        var save=g.Save();
        g.TranslateTransform(scout?29:162,(scout?81:89)+2*(float)Math.Sin(ms/410.0));
        if(!thought)g.RotateTransform(retry?0:(float)Math.Sin(ms/114.0)*7);
        using(var paper=new SolidBrush(Color.FromArgb(246,255,255,255)))
        using(var rim=new Pen(Color.FromArgb(145,accent),1.4f))
        using(var pen=new Pen(accent,2.6f))
        using(var paint=new SolidBrush(accent)){
            pen.StartCap=pen.EndCap=LineCap.Round;
            var bounds=new RectangleF(thought?-17:-14,-13,thought?34:28,26);
            if(scout)rim.Color=Color.FromArgb(236,177,76);
            g.FillEllipse(paper,bounds);g.DrawEllipse(rim,bounds);
            if(thought){
                g.FillEllipse(paper,-17,9,7,6);g.FillEllipse(paper,-21,16,4,4);
                for(int j=0;j<3;j++){
                    float lift=Math.Max(0,(float)Math.Sin(ms/208.0-j*1.1));
                    g.FillEllipse(paint,-10+j*8,-1-4*lift,4.6f,4.6f);
                }
            }else if(retry){
                if(scout)Shine(g,0,6,4.7f,Color.DarkOrange);
                else g.FillEllipse(paint,-2,4,4,4);
                for(int j=0;j<2;j++){
                    int r=8+5*j;
                    pen.Color=Color.FromArgb(65+(int)(190*(.5+.5*Math.Sin(ms/205.0-j*1.35))),accent);
                    g.DrawArc(pen,-r,6-r,2*r,2*r,226,88);
                }
            }else{
                g.DrawLine(pen,0,-7,0,1);g.FillEllipse(paint,-1.8f,4,3.6f,3.6f);
                g.DrawLine(pen,12,-12,16,-18);g.DrawLine(pen,16,-8,21,-10);
            }
        }
        g.Restore(save);
    }
    internal bool Draw(Graphics g,Pet p,string action,bool crown,long ms,string mode="normal",PetWalk gait=null,Tap tap=null,long wall=0){
        var pack=Get(p.id);
        if(wall==0)wall=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        bool scout=p.scout!=null&&action=="reconnect";
        long flight=scout&&mode!="quiet"?Math.Max(0,wall-p.signalAt)%6000:-1;
        if(p.level>0&&tap==null&&gait==null&&action!="drag"&&action!="land"&&
           action!="handoff"&&action!="receive"&&action!="highfive"&&action!="stop"&&
           DrawShift(g,p,ms,wall,mode=="quiet",flight:flight)){
            if(crown)DrawCrown(g,pack);
            DrawSignal(g,action,mode=="quiet"?0:ms,scout);
            return true;
        }
        var pose=flight>=0?ScoutPose(p,flight):null;
        if(pose==null)pose=tap==null?Motion(pack,p,action,ms,mode):TapPose(pack,p,tap,ms);
        bool moving=action=="walk"&&gait!=null;
        bool seated=tap==null&&!moving&&(p.status=="work"||p.status=="wait");
        int level=seated&&DeskHelpers.Supports(p.id)?Math.Max(1,Math.Min(4,p.level>0?p.level:p.count)):0;
        if(level>0){
            companions.Prepare(Path.GetDirectoryName(deskFile),p.id,level);
            if(level==4)companions.Behind(g,p.id);
        }
        var seat=seated?g.Save():null;
        if(seated){
            // Hide the standing sprite's shoes behind the front panel, including on open-leg desks.
            g.SetClip(new Rectangle(0,0,200,202),CombineMode.Intersect);
            g.TranslateTransform(0,-5);
        }
        var mirror=moving&&gait.Direction<0?g.Save():null;
        if(mirror!=null){g.TranslateTransform(200,0);g.ScaleTransform(-1,1);}
        if(pose!=null)g.DrawImage(pose,20,66,160,160);
        else if(!Packed(g,pack,p,action,ms,moving?gait.Phase:-1))Intern(g,p,action,ms);
        if(mirror!=null)g.Restore(mirror);
        int bob=(int)(Math.Sin(ms/510.0)*3);
        if(pose==null&&action=="tea"){
            Box(g,Color.White,106,168+bob,17,14,6);
            Box(g,Color.FromArgb(255,222,172),78,163+bob,35,25,9);
            Dot(g,Color.Sienna,81,164+bob,29,7);
        }else if(pose==null&&action=="snack"){
            Box(g,Color.FromArgb(245,187,95),89,155+bob,30,30,15);
            for(int i=0;i<3;i++)Dot(g,ink,96+i*6,163+bob+i%2*8,4,4);
        }else if(pose==null&&action=="read"){
            Box(g,Color.White,66,158+bob,34,35,6);Box(g,Color.White,100,158+bob,34,35,6);
            using(var pen=new Pen(ink,2))for(int j=0;j<3;j++)g.DrawLine(pen,73,168+bob+j*6,93,168+bob+j*6);
        }
        if(seated){
            g.Restore(seat);
            bool active=p.status=="work"&&mode!="quiet";
            if(level>1)companions.Devices(g,p.id,level);
            Workstation(g,p,Anchor(pack,"desk",100,195),ms,active);
            if(level>0)companions.Front(g,p.id,level,ms,active,flight);
        }
        if(crown)DrawCrown(g,pack);
        DrawSignal(g,action,mode=="quiet"?0:ms,scout);
        string mark=tap!=null?"":p.status=="wait"?"?":action=="sleep"?"z":action=="highfive"?"★":"";
        if(mark!="")using(var f=new Font("Segoe UI",26,FontStyle.Bold,GraphicsUnit.Pixel))g.DrawString(mark,f,Brushes.DarkOrange,153,77);
        return pose!=null;
    }
    // One invitation at a time, so retain at most one atlas. Read it on approach.
    private Bitmap duetSheet;
    private string duetName;
    internal bool PrepareDuet(Rendezvous r){
        Visit v=r.visit;
        if(!r.travel||v.duet==null||v.duet.times==null||v.duet.times.Length==0||
            Get(v.from)==null||Get(v.to)==null)return false;
        if(v.duet.pair<0||v.duet.pair>55)return false;
        string key=v.duet.pair==0?v.kind:"pair-"+v.duet.pair.ToString("D2");
        if(duetName==key)return duetSheet!=null;
        if(duetSheet!=null)duetSheet.Dispose();
        duetSheet=null;duetName=key;
        switch(v.kind){
            case "tea":case "handoff":case "snack":case "join":case "print":case "highfive":break;
            default:return false;
        }
        var path=Path.Combine(Path.GetDirectoryName(deskFile),"duet-"+key+".png");
        try{
            using(var sheet=new Bitmap(path)){
                if(sheet.Width!=1664||sheet.Height!=240*((v.duet.times.Length+3)/4))return false;
                duetSheet=Sprite(sheet,"duet-"+key);
            }
        }catch(ArgumentException){}catch(IOException){}catch(UnauthorizedAccessException){}catch(OutOfMemoryException){}
        return duetSheet!=null;
    }
    internal void DrawDuet(Graphics g,Rendezvous r){
        int index=r.Cel();
        var save=g.Save();
        g.TranslateTransform((r.a.X+r.b.X+r.cell)*.5f,(r.a.Y+r.b.Y)*.5f);
        float unit=r.cell/200f;
        bool flip=(r.visit.from==r.visit.duet.left)!=(r.a.X<r.b.X);
        g.ScaleTransform(flip?-unit:unit,unit);
        g.PixelOffsetMode=PixelOffsetMode.HighQuality;
        g.DrawImage(duetSheet,new RectangleF(-143,67,286,165),
            new RectangleF(index%4*416,index/4*240,416,240),GraphicsUnit.Pixel);
        if(r.visit.kind=="highfive"&&r.visit.duet.pair==0){
            float t=(r.age-3672)/520f;
            if(t>0&&t<1){
                using(var pen=new Pen(Color.FromArgb((int)(245*Math.Sin(Math.PI*t)),255,176,49),2.2f)){
                    pen.StartCap=pen.EndCap=LineCap.Round;
                    for(int i=-2;i<=2;i++){
                        double a=i*.38;
                        float x=(float)Math.Sin(a),y=-(float)Math.Cos(a),d=24+32*t;
                        g.DrawLine(pen,d*x,117+d*y,(d+6)*x,117+(d+6)*y);
                    }
                }
            }
        }
        g.Restore(save);
    }
    internal void VisitorCrown(Graphics g,Pet p){DrawCrown(g,Get(p.id));}
    internal void EmptyDesk(Graphics g,Pet p,long ms,long wall){
        if(p.level>0)DrawShift(g,p,ms,wall,true,true);
    }
    // Use the pack's dedicated standing frames, without the seated fallback or a second desk.
    internal void Visitor(Graphics g,Pet p,string action,bool crown,long ms,double steps,int facing){
        var pack=Get(p.id);
        var save=g.Save();
        if(facing<0){g.TranslateTransform(200,0);g.ScaleTransform(-1,1);}
        if(!Packed(g,pack,p,action,ms,steps))Intern(g,p,action,ms);
        g.Restore(save);
        if(crown)DrawCrown(g,pack);
    }
}
