using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

// The same 200 x 250 logical cell is used for each pet, including multi-monitor scaling.
// The helper lives in the foreground at every level. Only the surrounding equipment changes.
internal sealed partial class DeskHelpers : IDisposable {
    private const double Tau=2*Math.PI;
    private Bitmap helpers,equipment,wing,dragon;
    private bool triedHelpers,triedEquipment;
    private static Bitmap Sheet(string file,int width,int height){
        try{
            using(var source=new Bitmap(file)){
                if(source.Width==width&&source.Height==height)
                    return source.Clone(new Rectangle(0,0,width,height),PixelFormat.Format32bppPArgb);
            }
        }catch(ArgumentException){}catch(IOException){}catch(UnauthorizedAccessException){}catch(OutOfMemoryException){}
        return null;
    }
    public void Dispose(){
        foreach(var tile in samples.Values)tile.Dispose();
        samples.Clear();
        ReleaseTeam();
        foreach(var b in new[]{helpers,equipment,wing,dragon})if(b!=null)b.Dispose();
        helpers=equipment=wing=dragon=null;
        triedEquipment=triedHelpers=false;
    }
    internal void Prepare(string folder,string id,int level){
        int index=TeamIndex(id);
        if(index>=0){
            PrepareTeam(folder,index,level);
            return;
        }
        if(!triedHelpers){
            triedHelpers=true;
            helpers=Sheet(Path.Combine(folder,"desk-helpers.png"),1254,1254);
        }
        if(level>=2&&!triedEquipment){
            triedEquipment=true;
            equipment=Sheet(Path.Combine(folder,"desk-equipment.png"),1448,1086);
        }
    }
    internal static bool Supports(string id){return id=="gpt"||id=="deepseek"||id=="gemini"||TeamIndex(id)>=0;}

    // The two atlases have irregular gutters. Never sample a neighbouring tile at small sizes.
    private static readonly Rectangle[] gear={
        new Rectangle(3,26,350,294),new Rectangle(405,4,286,331),
        new Rectangle(709,5,362,342),new Rectangle(1087,68,361,226),
        new Rectangle(22,366,322,345),new Rectangle(348,377,368,326),
        new Rectangle(720,380,370,284),new Rectangle(1118,376,330,335),
        new Rectangle(0,760,354,284),new Rectangle(360,762,352,282),
        new Rectangle(724,735,357,330),new Rectangle(1083,735,365,330)
    };
    private static readonly Rectangle[] props={
        new Rectangle(4,0,437,407),new Rectangle(448,22,365,379),new Rectangle(829,5,423,405),
        new Rectangle(14,411,423,407),new Rectangle(448,426,394,368),new Rectangle(855,432,376,368),
        new Rectangle(0,820,470,414),new Rectangle(470,834,350,330),new Rectangle(904,809,300,417)
    };
    // Filter tiny moving parts once before rotation. Keep pivot coordinates in
    // original artwork pixels; the atlas and all its samples share a lifetime.
    private readonly System.Collections.Generic.Dictionary<Tuple<Bitmap,Rectangle,int>,Bitmap> samples=
        new System.Collections.Generic.Dictionary<Tuple<Bitmap,Rectangle,int>,Bitmap>();
    private static Bitmap Filter(Bitmap source,Rectangle tile,int width){
        var b=new Bitmap(width,Math.Max(1,(int)Math.Round((double)width*tile.Height/tile.Width)),PixelFormat.Format32bppPArgb);
        try{
            using(var g=Graphics.FromImage(b)){
                g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                g.DrawImage(source,new Rectangle(Point.Empty,b.Size),tile,GraphicsUnit.Pixel);
            }
            return b;
        }catch{b.Dispose();throw;}
    }
    private void Sample(Graphics g,Bitmap source,Rectangle dest,Rectangle tile,int width){
        var key=Tuple.Create(source,tile,width);
        Bitmap image;
        if(!samples.TryGetValue(key,out image))samples[key]=image=Filter(source,tile,width);
        g.InterpolationMode=InterpolationMode.Bilinear;
        g.DrawImage(image,dest,0,0,image.Width,image.Height,GraphicsUnit.Pixel);
    }
    private void Place(Graphics g,Bitmap atlas,Rectangle tile,float x,float y,float width,float angle=0,bool left=false){
        if(atlas==null)return;
        var save=g.Save();
        float scale=width/tile.Width;
        g.TranslateTransform(x,y);
        if(angle!=0)g.RotateTransform(angle);
        g.ScaleTransform(left?-scale:scale,scale);
        var dest=new Rectangle(-tile.Width/2,-tile.Height/2,tile.Width,tile.Height);
        if((atlas==friends||atlas==helpers||atlas==sun)&&tile.Width>width*2.5f)
            Sample(g,atlas,dest,tile,(int)Math.Ceiling(width*2.5f));
        else g.DrawImage(atlas,dest,tile,GraphicsUnit.Pixel);
        g.Restore(save);
    }
    internal void Behind(Graphics g,string id){
        if(id=="gpt"){
            Place(g,helpers,props[0],100,115,122);
            Place(g,equipment,gear[2],49,113,87,-7);
            Place(g,equipment,gear[2],151,113,87,7,true);
        }else if(id=="deepseek"){
            Place(g,helpers,props[3],100,130,152);
            Place(g,equipment,gear[7],26,124,46,-8);
            Place(g,equipment,gear[7],174,124,46,8,true);
        }else if(id=="gemini"){
            Place(g,helpers,props[6],100,130,167);
            Place(g,equipment,gear[10],33,111,54,-12);
            Place(g,equipment,gear[11],167,111,54,14);
        }else TeamBackdrop(g,TeamIndex(id));
    }
    internal void Devices(Graphics g,string id,int level){
        if(level<2)return;
        int team=TeamIndex(id);
        if(team>=0){TeamDevices(g,team,level);return;}
        if(equipment==null)return;
        if(id=="gpt"){
            if(level>=4){
                Place(g,equipment,gear[3],31,120,51,-14);
                Place(g,equipment,gear[3],169,120,51,14,true);
            }
            Place(g,equipment,gear[0],33,150,55,-5);
            if(level>=3)Place(g,equipment,gear[1],167,149,44);
        }else if(id=="deepseek"){
            Place(g,equipment,gear[4],167,147,48,5);
            if(level>=3){
                Place(g,equipment,gear[5],34,152,61,-3);
                Place(g,equipment,gear[6],level>=4?151:42,level>=4?81:108,47,-8,level<4);
            }
        }else if(id=="gemini"){
            Place(g,equipment,gear[8],33,149,55,-9);
            if(level>=3)Place(g,equipment,gear[9],167,150,62,3);
        }
    }
    internal void Front(Graphics g,string id,int level,long ms,bool active,long flight=-1){
        // Stop in a resting pose while waiting or in quiet mode. No task-count multiplier.
        double cycle=active?(ms%6000)/6000.0:0;
        int team=TeamIndex(id);
        if(team>=0){TeamFront(g,team,level,cycle,active);return;}
        if(helpers==null)return;
        if(id=="gpt"){
            if(level>=4)Place(g,helpers,props[2],175,199,47,-7);
            Dragon(g,cycle,active,flight,ms);
        }else if(id=="deepseek"){
            if(level>=4)Place(g,helpers,props[5],175,204,47);
            Sub(g,cycle,level>=4,active);
        }else if(id=="gemini"){
            if(level>=4)Place(g,helpers,props[8],178,200,35);
            Cat(g,cycle,active);
        }
    }
    private static void Ellipse(Graphics g,Color color,float x,float y,float rx,float ry){
        using(var brush=new SolidBrush(color))g.FillEllipse(brush,x-rx,y-ry,2*rx,2*ry);
    }
    private static float Wave(double turns){return (float)Math.Sin(turns*Tau);}
    // Split only the near wing at its shoulder. Keep the head, paws, star and tail rigid.
    private void RigDragon(){
        var tile=props[1];
        using(var outline=new GraphicsPath()){
            outline.AddPolygon(new[]{
                new Point(1,188),new Point(69,169),new Point(105,168),new Point(113,198),
                new Point(131,217),new Point(159,226),new Point(156,245),new Point(124,261),
                new Point(91,279),new Point(45,265),new Point(8,282),new Point(1,275)
            });
            wing=new Bitmap(tile.Width,tile.Height,PixelFormat.Format32bppPArgb);
            dragon=new Bitmap(tile.Width,tile.Height,PixelFormat.Format32bppPArgb);
            using(var g=Graphics.FromImage(wing)){
                g.SetClip(outline);
                g.DrawImageUnscaled(helpers,-tile.X,-tile.Y);
            }
            using(var g=Graphics.FromImage(dragon)){
                g.SetClip(outline,CombineMode.Exclude);
                g.DrawImageUnscaled(helpers,-tile.X,-tile.Y);
            }
        }
    }
    private float altitude;
    private long dragonTick;
    private static float Glide(long age,int start,int duration){
        float f=Math.Max(0,Math.Min(1,(age-start)/(float)duration));
        return f*f*(3-2*f);
    }
    private void Dragon(Graphics g,double t,bool active,long flight,long ms){
        if(wing==null)RigDragon();
        // Keep the wing beat continuous, even if the connection comes back mid-flight.
        float target=flight<0?0:Glide(flight,440,1330)-Glide(flight,3620,1450);
        float step=ms>dragonTick?Math.Min(1,(ms-dragonTick)/640f):0;
        altitude=!active?0:ms<dragonTick?target:Math.Max(altitude-step,Math.Min(altitude+step,target));
        dragonTick=ms;
        float beat=Wave(9*t),lift=active?4+3*Wave(3*t)+1.4f*Wave(9*t-.18):0;
        Ellipse(g,Color.FromArgb((int)(68-55*altitude),90,44,119),27,222,17-lift*.45f-7*altitude,2.4f);
        var save=g.Save();
        g.TranslateTransform(7+altitude*(1+3*Wave(2*t)),178-lift-76*altitude);
        if(altitude>0){
            g.TranslateTransform(21,22);
            g.RotateTransform(-8*altitude+4*altitude*Wave(3*t));
            g.TranslateTransform(-21,-22);
        }
        g.ScaleTransform(.117f,.117f);
        // The folded membrane remains attached under the moving wing root.
        Ellipse(g,Color.FromArgb(156,89,201),147,233,22,15);
        var hinge=g.Save();
        g.TranslateTransform(155,232);
        g.RotateTransform(active?10+39*beat:0);
        g.ScaleTransform(active?1.13f+.16f*Wave(9*t+.16):1,1);
        Sample(g,wing,new Rectangle(-155,-232,365,379),new Rectangle(Point.Empty,wing.Size),128);
        g.Restore(hinge);
        Sample(g,dragon,new Rectangle(0,0,365,379),new Rectangle(Point.Empty,dragon.Size),128);
        g.Restore(save);
    }
    private void Sub(Graphics g,double t,bool reef,bool active){
        // A broad ellipse in front of the tank. The heading changes at zero horizontal speed.
        t+=.125;
        float radius=reef?56:71;
        float x=active?(reef?85:100)-radius*Wave(t+.25):27;
        float y=active?200+5*Wave(t*2)-2*Wave(t):201;
        float speed=Wave(t);
        bool left=speed<0;
        if(active){
            for(int i=0;i<3;i++){
                float age=(float)((t*6+i/3.0)%1);
                float bx=x+(left?1:-1)*(16+age*12);
                if(bx>4&&bx<196){
                    using(var pen=new Pen(Color.FromArgb((int)(225*(1-age)),79,188,247),1.2f))
                        g.DrawEllipse(pen,bx-2,198-age*18,3+age*3,3+age*3);
                }
            }
        }
        var state=g.Save();
        g.TranslateTransform(x,y);
        if(left)g.ScaleTransform(-1,1);
        float turn=active?1-Math.Min(1,Math.Abs(speed)*4):0;
        if(active)g.RotateTransform((1-turn)*7*Wave(2*t+.25));
        var hull=g.Save();
        g.ScaleTransform(1-.47f*turn,1);
        // The rotor turns independently of the hull, leaving the forward claws level.
        var rotor=g.Save();
        g.TranslateTransform(-14,0);
        g.ScaleTransform(1,active?Math.Max(.06f,Math.Abs(Wave(t*18+.25))):1);
        Place(g,helpers,new Rectangle(448,522,61,166),-3,0,6.3f);
        g.Restore(rotor);
        Place(g,helpers,new Rectangle(509,426,333,368),3.15f,0,34.5f);
        g.Restore(hull);
        // At either end of the tank the sub faces the viewer before changing heading.
        if(turn>0){
            float nose=10*(1-turn),r=6+5.6f*turn;
            if(turn>.35f){
                foreach(int sign in new[]{-1,1}){
                    float fin=sign*(6+6*turn);
                    Ellipse(g,Color.MidnightBlue,fin,4,6*turn,3*turn);
                    Ellipse(g,Color.DeepSkyBlue,fin,3.6f,5*turn,2*turn);
                }
            }
            Ellipse(g,Color.FromArgb(60,48,86),nose,0,r+1,r+1);
            using(var shell=new LinearGradientBrush(new PointF(nose,-r),new PointF(nose,r),
                    Color.FromArgb(255,250,126),Color.FromArgb(222,117,18)))
                g.FillEllipse(shell,nose-r,-r,r*2,r*2);
            // Use the hull's own glass and reflections for the head-on view.
            float glass=6+2.4f*turn;
            var lens=g.Save();
            using(var aperture=new GraphicsPath()){
                aperture.AddEllipse(nose-glass,-glass,2*glass,2*glass);
                g.SetClip(aperture,CombineMode.Intersect);
                g.DrawImage(helpers,new RectangleF(nose-glass,-glass,2*glass,2*glass),
                    new RectangleF(654,524,116,144),GraphicsUnit.Pixel);
            }
            g.Restore(lens);
        }
        g.Restore(state);
    }
    private void Cat(Graphics g,double t,bool active){
        float lift=active?10+7*Wave(3*t):0;
        float x=26+3*Wave(2*t);
        float y=202-lift;
        Ellipse(g,Color.FromArgb(65,108,69,210),x,222,17-lift*.42f,2.6f);
        if(active){
            using(var glow=new Pen(Color.FromArgb(145,84,218,255),1.4f))
                g.DrawEllipse(glow,x-11,218+Wave(6*t),22,4);
        }
        var save=g.Save();
        g.TranslateTransform(x,y);
        g.RotateTransform(6*Wave(t*3+.12));
        Place(g,helpers,new Rectangle(470,884,350,280),0,2,43);
        Place(g,helpers,new Rectangle(554,834,198,50),1,-17+Wave(t*6),24.3f);
        g.Restore(save);
    }
}
