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
    Bitmap Asset(string key){
        Bitmap image;
        if(shiftArt.TryGetValue(key,out image))return image;
        string file=Path.Combine(Path.GetDirectoryName(deskFile),"office-"+key+".png");
        try{
            using(var source=new Bitmap(file)){
                if(source.Width<=1500&&source.Height<=1500)
                    image=source.Clone(new Rectangle(0,0,source.Width,source.Height),System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
            }
        }catch(ArgumentException){}catch(IOException){}catch(UnauthorizedAccessException){}
        shiftArt.Add(key,image);
        return image;
    }
    void ClearShift(){
        foreach(var image in shiftArt.Values)if(image!=null)image.Dispose();
        shiftArt.Clear();
    }
    static readonly int[,] WorkClips={{1,8,2,7},{1,8,3,4},{1,2,3,4},{1,4,8,2},{7,3,8,1},{1,3,4,5},{9,1,2,6},{8,1,2,3},{1,2,3,4},{1,3,2,6},{2,7,3,5}};
    static readonly int[] Before={7,8,7,8,2,5,3,4,2,6,3};
    static readonly int[] After={3,2,9,2,9,2,4,9,6,1,9};
    static Rectangle R(int x,int y,int xx,int yy){return Rectangle.FromLTRB(x,y,xx,yy);}
    static readonly Rectangle[] finalPose={
        R(14,14,634,620),R(641,20,1248,620),R(15,626,629,1244),R(640,652,1246,1245),
        R(6,10,646,604),R(647,14,1254,604),R(2,651,621,1242),R(623,639,1251,1241),
        R(38,16,593,592),R(641,49,1230,585),R(30,639,609,1220),R(648,650,1222,1240)};
    static float Ease(float t,float a,float b){float v=Math.Max(0,Math.Min(1,(t-a)/(b-a)));return v*v*(3-2*v);}
    static float Wave(float v){return (float)Math.Sin(v*Math.PI*2);}
    static float Bell(float t,float a,float b){return Wave(.5f*Ease(t,a,b));}
    static void Stamp(Graphics g,Bitmap image,Rectangle src,float x,float y,float w,float h,float angle=0){
        if(image==null||w<.1f||h<.1f)return;
        var m=g.Save();g.TranslateTransform(x,y);g.RotateTransform(angle);
        g.DrawImage(image,new RectangleF(-w/2,-h/2,w,h),src,GraphicsUnit.Pixel);g.Restore(m);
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
    // Hinges are in the original illustration's pixel space. Hands and held objects
    // travel as a unit. Use the underlying pose as the occluded part of the joint.
    static void Hinge(Graphics g,Bitmap img,int x,int y,float angle,params int[] shape){
        var state=g.Save();
        g.TranslateTransform(x,y);g.RotateTransform(angle);g.TranslateTransform(-x,-y);
        var pts=new Point[shape.Length/2];
        for(int i=0;i<pts.Length;i++)pts[i]=new Point(shape[i*2],shape[i*2+1]);
        using(var path=new GraphicsPath()){
            path.AddPolygon(pts);g.SetClip(path,CombineMode.Intersect);
            var box=Rectangle.Ceiling(path.GetBounds());g.DrawImage(img,box,box,GraphicsUnit.Pixel);
        }
        g.Restore(state);
    }
    void Victory(Graphics g,int index,float t){
        bool separate=index==3||index==4||index==9;
        var b=Asset(separate?"final-"+Roles[index]:"pose-"+index/4);
        if(b==null)return;
        var src=separate?new Rectangle(0,0,b.Width,b.Height):finalPose[index];
        var state=g.Save();float h=index==11?96:index==4?119:index==7?114:111;
        float s=h/src.Height;
        float u=Math.Max(0,t-1);
        float lift=Bell(u,0,.48f)*3;
        float dy=index==11?1.1f*Wave(t*.47f):-lift-1.2f*Wave(u*.8f);
        float y=index==11?189:195;
        h+=index==11?0:10;
        if(index==4)dy-=Bell(u,0,1.65f)*4;
        float lean=index==9?3.2f*Wave(u*.85f):index==2?8*Wave(u*.66f):index==3?2.6f*Wave(u*.72f):index==4?-4*Bell(u,0,1.5f):0;
        g.TranslateTransform(100,y+dy);g.RotateTransform(lean);
        g.ScaleTransform(s,s);g.TranslateTransform(-src.Left-.5f*src.Width,-src.Bottom);
        g.DrawImage(b,src,src,GraphicsUnit.Pixel);
        switch(index){
            case 0:
                Hinge(g,b,282,487,6*Wave(u*1.6f),231,434,338,412,391,354,443,357,472,435,422,514,363,517,314,548);
                break;
            case 1:
                Hinge(g,b,839,500,-10*Bell(u,.18f,1.42f),793,396,859,392,913,381,962,395,950,429,891,423,862,469,836,497,795,487);
                break;
            case 5:
                Hinge(g,b,822,438,5*Wave(u*1.6f),684,344,735,305,815,268,895,293,959,398,861,439,838,479,804,461,800,416);
                break;
            case 7:
                Hinge(g,b,815,1037,4*Wave(u*1.8f),715,909,760,846,800,854,830,954,869,1005,830,1055,777,1034);
                break;
        }
        g.Restore(state);
        float tw=Bell(u,.25f,.85f)+Bell(u,1.02f,1.55f);
        switch(index){
            case 0: Shine(g,137,124,8*tw,Color.Gold);Shine(g,148,139,5*tw,Color.Goldenrod);break;
            case 1: Steam(g,131,142,t,Color.LightBlue);break;
            case 3: Steam(g,80,132,t,Color.Wheat);Steam(g,124,132,t+.4f,Color.Wheat);break;
            case 6: Shine(g,69,140,5*tw,Color.Gold);break;
            case 7: Shine(g,75,114,6*tw,Color.Gold);break;
            case 8: Shine(g,51,108,9*Bell(u,.05f,.37f),Color.Orange);break;
            case 9: Shine(g,151,102,6*tw,Color.DeepPink);break;
            case 10: Shine(g,140,123,5*tw,Color.Gold);break;
        }
    }
    void Acting(Graphics g,Pet p,int i,int clip,float elapsed,string fallback,long ms,float raise){
        var pack=Get(p.id);Bitmap frame=null;
        if(clip>0){
            var c=GetClip(pack,"emote0"+clip);
            if(c!=null&&c.Length()>0)frame=Load(p.id,c.At((long)(1000*elapsed),c.Length()));
        }
        string[] seq;
        if(frame==null&&pack.animations!=null&&pack.animations.TryGetValue(fallback,out seq)&&seq!=null&&seq.Length>0){
            frame=Load(p.id,seq[(ms/115)%seq.Length]);
        }
        if(frame==null){Intern(g,p,"",ms);return;}
        g.DrawImage(frame,20,61-raise,160,160);
    }
    // Fold only the equipment. Keep the front of each desk anchored.
    void Desk(Graphics g,Pet p,int i,float t,long ms,float away,bool active){
        PointF anchor=Anchor(Get(p.id),"desk",100,195);
        int x=p.desk[0],y=p.desk[1];
        float width=i==4||i==10?154:168;
        float bottom=Math.Max(216,Math.Min(227,anchor.Y+32));
        var save=g.Save();
        g.TranslateTransform(100-width/2,bottom-width/2+away*88);
        g.ScaleTransform(width/512,width/512);
        int cut=new[]{114,117,127,117,125,126,112,118,127,120,113}[i];
        Action<int,int,int,int,float> slab=(a,b,c,d,k)=>{
            if(k>.001f)g.DrawImage(stations,new RectangleF(a,d-(d-b)*k,c-a,(d-b)*k),R(x+a,y+b,x+c,y+d),GraphicsUnit.Pixel);
        };
        float collapse=1-Ease(t,.15f,.92f);
        if(t>=0){
            var color=ColorTranslator.FromHtml(new[]{"#f8eaf7","#5cd4fa","#645193","#cd8b56","#676378","#bc7160","#ffe599","#adabd4","#fb978a","#ffcaec","#ffe2aa"}[i]);
            using(var brush=new SolidBrush(color))g.FillRectangle(brush,54,cut,402,22);
        }
        slab(0,cut,512,256,1);
        if(i==2){
            slab(0,0,86,cut,1-Ease(t,.03f,.42f));slab(86,0,202,cut,1-Ease(t,.03f,.42f));
            slab(202,0,338,cut,1-Ease(t,.25f,.64f));slab(338,0,452,cut,1-Ease(t,.47f,.86f));
            slab(452,0,512,cut,1-Ease(t,.47f,.86f));
        }else{
            int a=new[]{173,166,0,166,112,168,158,158,182,145,166}[i];
            int b=new[]{369,344,0,334,386,352,368,345,355,362,340}[i];
            float left=i==0||i==5||i==9?1-Ease(t,.34f,.87f):1;
            float right=i==3||i==5||i==8||i==9?1-Ease(t,.42f,.98f):1;
            slab(0,0,a,cut,left);slab(a,0,b,cut,collapse);slab(b,0,512,cut,right);
        }
        if(active)DeviceLights(g,p.id,ms/2100.0);
        if(i==7&&t>=2.5f)for(int j=0;j<3;j++){
            float phase=t-2.5f-j*.3f;
            float hit=Bell(phase,0,.44f);
            if(hit>0)Shine(g,146+110*j,166,17*hit,Color.MediumPurple);
        }
        if(i==6&&t>0){
            using(var brush=new SolidBrush(Color.FromArgb((int)(90*Ease(t,0,1)),47,41,108)))
                g.FillEllipse(brush,389,32,56,57);
        }
        g.Restore(save);
    }
    void Life(Graphics g,int i,int item,float t,long ms,float off,int level){
        int code=i*4+item;
        float size=32,x=i==4||i==10?158:161,baseY=186;
        if(i==5||i==1)x=163;
        if(i==4)x=171;
        if(level==4&&t<0&&i!=7&&i!=8){
            x=(i==1||i==5)?143:139;
            size=27; baseY=189;
        }
        // The prop goes into the hand or is put away before that same object is used.
        if(t>=0){
            if(code==4||code==10||code==25||code==41||code==42)size*=1-Ease(t,.03f,.6f);
            if(level==4){
                float k=Ease(t,0,.6f);x=(i==1||i==5?143:139)*(1-k)+x*k;
                baseY+=3*(1-k);size*=.84f+.16f*k;
            }
        }
        if(code==18){size=18;x=157;baseY=181;}
        if(size<1)return;
        var b=rects[code];float height=size*b.Height/Math.Max(b.Width,b.Height);
        float y=baseY-height/2+88*off;
        using(var brush=new SolidBrush(Color.FromArgb(63,56,38,61)))g.FillEllipse(brush,x-size*.45f,baseY-2+88*off,size*.9f,4);
        Prop(g,code,x,y,size);
        if((code==1||code==21||code==26)&&t<0)Steam(g,x,y-height*.35f,ms/1000f,Color.LightSlateGray);
    }
    void PackUp(Graphics g,int i,float t){
        if(t<0)return;
        float a=Ease(t,.1f,.8f),b=Ease(t,2.6f,3.4f);
        switch(i){
            case 0:
                if(t>2.62f){
                    float f=Ease(t,2.62f,3.32f);
                    Prop(g,3,126-75*f,139+28*f-15*Bell(f,0,1),34*f,-10*(1-f));Shine(g,57,146,8*Bell(t,3.25f,3.9f),Color.Gold);
                }
                break;
            case 1:
                if(t<1){Prop(g,4,100,164,38*a);Prop(g,7,100+21*a,164-22*a,38*Bell(t,0,1),25*a);}
                if(t>2.6f)Prop(g,4,103,167,40*b);
                break;
            case 2:if(t>2.66f)Prop(g,10,101+27*Ease(t,3.85f,4.38f),168,36*b,6*Wave(t*.6f));break;
            case 3:
                Prop(g,45,103-26*a,164+8*a,30*a,-13*(1-a));
                if(t>2.6f)Prop(g,15,111-58*b,152+15*b,32*b,12*(1-b));
                break;
            case 4:
                Shine(g,50,160,6*Bell(t,.44f,1.1f),Color.Orange);break;
            case 5:
                Prop(g,46,88-16*a,135+36*a,33*a,48*a);
                if(t>2.65f&&t<4.4f)Prop(g,23,108,155,44*b*(1-Ease(t,4,4.4f)),8*Wave(t*1.3f));break;
            case 6:
                if(t<1){Prop(g,27,92,163,37*a);Prop(g,25,92,116+47*a,19*Bell(t,0,1),15*(1-a));}break;
            case 7:
                for(int j=0;j<3;j++){
                    float f=Ease(t,.04f+j*.16f,.65f+j*.16f);if(f>0&&f<1)Prop(g,31,110+32*f,141+33*f,30*Bell(f,0,1),f*17);
                }break;
            case 8:
                if(t>2.65f&&t<4.4f)Prop(g,47,100,160,43*b*(1-Ease(t,4,4.4f)));break;
            case 9:
                if(t>2.6f)Prop(g,39,63-16*b,113+55*b,36*b,25*(1-b));break;
            case 10:
                if(t<1){
                    Prop(g,43,119,148,47);
                    for(int j=0;j<3;j++){
                        float k=Ease(t,.08f+j*.24f,.29f+j*.24f);
                        float x=107,y=142+j*8.3f;
                        if(k>0)using(var pen=new Pen(Color.ForestGreen,1.7f)){
                            g.DrawLine(pen,x-2,y,x,y+2);g.DrawLine(pen,x,y+2,x+5*k,y+2-7*k);
                        }
                    }
                }break;
        }
    }
    bool DrawShift(Graphics g,Pet p,long ms,long now,bool quiet){
        int i=Array.IndexOf(Roles,p.id);
        if(i<0||Get(p.id)==null||p.desk==null||p.desk.Length!=2||p.level<1||p.level>4)return false;
        if(!LoadStations())return false;
        bool work=p.status=="work";
        bool active=work&&!quiet;
        float t=p.finished>0?Math.Max(0,(now-p.finished)/1000f):-1;
        float t0=Math.Max(0,(now-p.changed)/1000f);
        float off=t<0?0:Ease(now-p.leave,-650,0);
        if(t>=0&&quiet)t=5;
        int level=p.level;
        companions.WingTime=active?(int)(ms%6000):0;
        companions.Prepare(Path.GetDirectoryName(deskFile),p.id,level);
        float fold=Ease(t,0,.75f),deploy=1-fold;
        if(level==4&&deploy>0){
            var m=g.Save();g.TranslateTransform(100,172);g.ScaleTransform(deploy,deploy);g.TranslateTransform(-100,-172);
            companions.Behind(g,p.id);g.Restore(m);
        }
        var body=g.Save();
        g.SetClip(new Rectangle(0,0,200,off>0?230:202),CombineMode.Intersect);
        if(t<0){
            int clip=active&&t0<1.14f?WorkClips[i,level-1]:0;
            Acting(g,p,i,clip,t0,work?"type_normal":"wait",ms,clip==0?0:2*Bell(t0,0,1.12f));
        }else if(off>.38f)Acting(g,p,i,0,0,"idle",ms,0);
        else if(t<1)Acting(g,p,i,Before[i],t,"wait",ms,-4*Bell(t,.72f,1));
        else if(t<2.65f&&HasPose(i))Victory(g,i,t);
        else if(i==10&&HasPose(11)){/* The resting pose sits in front of the desk. */}
        else if(t<4.4f)Acting(g,p,i,After[i],Math.Max(0,t-2.65f),"wait",ms,3*Bell(t,2.65f,3.18f));
        else Acting(g,p,i,0,0,i==2||i==6||i==7||i==8?"sleep":"wait",ms,-1.5f*Wave(t*.4f));
        g.Restore(body);
        if(deploy>0){
            var m=g.Save();g.TranslateTransform(0,fold*85);g.SetClip(new RectangleF(0,0,200,187-85*fold),CombineMode.Intersect);
            companions.Devices(g,p.id,level);g.Restore(m);
        }
        Desk(g,p,i,t,ms,off,active);
        if(i==10&&t>=2.65f&&off<=.38f&&HasPose(11))Victory(g,11,t);
        if(t>=0&&off<1){var packed=g.Save();g.TranslateTransform(0,off*88);
            PackUp(g,i,t);g.Restore(packed);}
        if(off<1){
            var m=g.Save();
            g.SetClip(new Rectangle(0,0,200,229),CombineMode.Intersect);
            Life(g,i,Math.Max(0,Math.Min(2,p.item)),t,active?ms:0,off,level);
            g.TranslateTransform(0,off*60);
            companions.Front(g,p.id,t>=0?1:level,ms,active);
            g.Restore(m);
        }
        return true;
    }
    bool HasPose(int i){
        return Asset(i==3||i==4||i==9?"final-"+Roles[i]:"pose-"+i/4)!=null;
    }
}
