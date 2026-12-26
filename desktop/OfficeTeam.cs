using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

internal sealed partial class DeskHelpers {
    // The first eight friend tiles use this order, followed by their personal items.
    private static readonly string[] ids={"claude","grok","qwen","kimi","glm","minimax","doubao","intern"};
    private static int TeamIndex(string id){return Array.IndexOf(ids,id);}
    // The same emote numbers used by the original member packs, in Lv.2 / 3 / 4 order.
    private static readonly string[][] reactions={
        new[]{"emote04","emote08","emote02"}, // Claude reads, annotates, sips
        new[]{"emote03","emote08","emote01"}, // Grok challenges, teases, raises the axe
        new[]{"emote03","emote04","emote05"}, // Qwen chooses words, inks the brush, writes
        new[]{"emote01","emote02","emote04"}, // Kimi stargazes, focuses, plays the flute
        new[]{"emote01","emote02","emote03"}, // GLM checks the ledger
        new[]{"emote02","emote03","emote04"}, // MiniMax frames, listens, directs
        new[]{"emote03","emote02","emote06"}, // Doubao listens, talks, signs a heart
        new[]{"emote07","emote03","emote05"}  // The intern asks, takes notes, catches the files
    };
    internal static string UpgradePose(string id,int count){
        int index=TeamIndex(id);
        return index<0||count<2?null:reactions[index][Math.Min(4,count)-2];
    }
    private Bitmap friends,devices,fantasy,stories;
    private bool triedFriends,triedDevices,triedFantasy,triedStories;
    private readonly Joint[] joints=new Joint[8];
    private void ReleaseTeam(){
        if(sun!=null)sun.Dispose();sun=null;triedSun=false;
        foreach(var sheet in new[]{friends,devices,fantasy,stories})if(sheet!=null)sheet.Dispose();
        friends=devices=fantasy=stories=null;
        triedFriends=triedDevices=triedFantasy=triedStories=false;
        for(int i=0;i<joints.Length;i++){
            if(joints[i]!=null)joints[i].Dispose();
            joints[i]=null;
        }
    }
    private void PrepareTeam(string folder,int index,int level){
        if(!triedFriends){
            triedFriends=true;
            friends=Sheet(Path.Combine(folder,"office-friends.png"),1254,1254);
        }
        if(level>=2&&!triedDevices){
            triedDevices=true;
            devices=Sheet(Path.Combine(folder,"office-devices.png"),1254,1254);
        }
        if(level<4)return;
        if(index==1&&!triedSun){triedSun=true;sun=Sheet(Path.Combine(folder,"office-Grok-eclipse.png"),1254,1254);}
        if(index<4&&!triedFantasy){
            triedFantasy=true;
            fantasy=Sheet(Path.Combine(folder,"office-fantasy-v2.png"),1254,1254);
        }
        if(index>=4&&!triedStories){
            triedStories=true;
            stories=Sheet(Path.Combine(folder,"office-stories-v2.png"),1254,1254);
        }
    }
    private static Rectangle Tile(int left,int top,int right,int bottom){
        return Rectangle.FromLTRB(left,top,right,bottom);
    }
    private static readonly Rectangle[] costumes={
        Tile(10,1,308,311),Tile(314,64,626,276),Tile(627,42,935,284),Tile(944,26,1244,286),
        Tile(10,313,311,618),Tile(320,314,619,618),Tile(628,317,937,617),Tile(946,315,1233,619),
        Tile(12,628,304,934),Tile(373,627,566,936),Tile(624,627,939,930),Tile(957,627,1244,936),
        Tile(27,944,286,1245),Tile(321,970,603,1230),Tile(618,943,937,1247),Tile(942,944,1247,1254)
    };
    private static readonly Rectangle[] tools={
        Tile(21,20,296,308),Tile(316,2,620,308),Tile(685,8,886,307),Tile(944,53,1254,285),
        Tile(6,326,307,620),Tile(309,322,618,617),Tile(624,321,939,618),Tile(941,318,1249,621),
        Tile(4,639,300,923),Tile(309,643,616,922),Tile(626,631,936,927),Tile(938,664,1253,900),
        Tile(53,939,257,1248),Tile(289,964,623,1230),Tile(626,970,936,1233),Tile(938,949,1247,1238)
    };
    private static readonly Rectangle[] scenes={
        Tile(43,20,590,612),Tile(619,64,1254,569),Tile(0,655,629,1233),Tile(633,622,1240,1220),
        Tile(39,15,630,579),Tile(632,13,1234,581),Tile(7,646,639,1219),Tile(654,587,1189,1249)
    };
    internal int WingTime;
    private Bitmap sun;
    private bool triedSun;
    private void Raven(Graphics g){
        if(fantasy==null)return;
        double phase=WingTime*Tau/6000;
        float beat=(float)Math.Sin(phase*3);
        float reach=(float)Math.Pow(.5+.5*Math.Cos(phase-0.52),8);
        if(sun!=null)Place(g,sun,new Rectangle(0,0,sun.Width,sun.Height),101,127,154);
        for(int wing=0;wing<2;wing++){
            var save=g.Save();
            g.TranslateTransform(100,161+beat*1.2f-3*reach);
            if(wing==1)g.ScaleTransform(-1,1);
            g.RotateTransform(-14f+4.4f*beat-4*reach);
            g.ScaleTransform(.259f,.200f);
            Sample(g,fantasy,new Rectangle(-318,-445,318,505),Tile(619,64,937,569),210);
            g.Restore(save);
        }
    }
    private void TeamBackdrop(Graphics g,int index){
        if(index==1){Raven(g);return;}
        if(index<0)return;
        var art=index<4?fantasy:stories;
        float[] widths={147,187,171,155,161,168,162,127};
        float[] centers={130,129,133,128,128,129,127,131};
        Place(g,art,scenes[index],index==2?103:100,centers[index],widths[index],index==0?-22:index==2?6:0,index==2);
    }
    private void TeamDevices(Graphics g,int index,int level){
        if(devices==null)return;
        var a=tools[2*index];var b=tools[2*index+1];
        // Leave each member's signature prop visible instead of covering it with a second screen.
        switch(index){
            case 0:
                Place(g,devices,a,30,155,47,-5);
                if(level>=3)Place(g,devices,b,168,158,54,4);
                break;
            case 1:
                Place(g,devices,a,170,146,44,9);
                if(level>=3)Place(g,devices,b,34,162,60,-11);
                break;
            case 2:
                Place(g,devices,a,30,140,52,-10);
                if(level>=3)Place(g,devices,b,169,157,55,8);
                break;
            case 3:
                Place(g,devices,a,164,143,58,11);
                if(level>=3)Place(g,devices,b,33,153,54);
                break;
            case 4:
                Place(g,devices,a,165,161,50);
                if(level>=3)Place(g,devices,b,32,161,54);
                break;
            case 5:
                Place(g,devices,a,31,144,55,-6);
                if(level>=3)Place(g,devices,b,165,157,59,10);
                break;
            case 6:
                Place(g,devices,a,173,144,37,14);
                if(level>=3)Place(g,devices,b,39,159,55,-8);
                break;
            case 7:
                Place(g,devices,a,37,157,52,-12);
                if(level>=3)Place(g,devices,b,169,161,51,7);
                break;
        }
    }

    // Cache the pieces once, then pivot the moving piece at its attachment point.
    // The outline and pivot are in the original sprite sheet's pixel coordinates.
    private sealed class Joint : IDisposable {
        private readonly Bitmap fixedPiece,movingPiece;
        private readonly Rectangle tile;
        private readonly Point pivot;
        public Joint(Bitmap sheet,Rectangle area,int x,int y,params int[] coords){
            tile=area;
            pivot=new Point(x-area.Left,y-area.Top);
            var points=new Point[coords.Length/2];
            for(int i=0;i<points.Length;i++)points[i]=new Point(coords[2*i]-area.Left,coords[2*i+1]-area.Top);
            using(var path=new GraphicsPath()){
                path.AddPolygon(points);
                fixedPiece=Part(sheet,path,CombineMode.Exclude);
                movingPiece=Part(sheet,path,CombineMode.Replace);
            }
        }
        private Bitmap Part(Bitmap sheet,GraphicsPath path,CombineMode mode){
            var b=new Bitmap(tile.Width,tile.Height,PixelFormat.Format32bppPArgb);
            using(var g=Graphics.FromImage(b)){
                g.SetClip(path,mode);
                g.DrawImageUnscaled(sheet,-tile.X,-tile.Y);
            }
            using(b)return Filter(b,new Rectangle(Point.Empty,b.Size),128);
        }
        internal void Draw(Graphics g,float x,float y,float width,float angle,float swing,bool flip=false){
            var state=g.Save();
            g.InterpolationMode=InterpolationMode.Bilinear;
            g.TranslateTransform(x,y);
            if(flip)g.ScaleTransform(-1,1);
            g.RotateTransform(angle);
            g.ScaleTransform(width/tile.Width,width/tile.Width);
            g.TranslateTransform(-tile.Width*.5f,-tile.Height*.5f);
            var hinge=g.Save();
            g.TranslateTransform(pivot.X,pivot.Y);
            g.RotateTransform(swing);
            g.DrawImage(movingPiece,-pivot.X,-pivot.Y,tile.Width,tile.Height);
            g.Restore(hinge);
            g.DrawImage(fixedPiece,0,0,tile.Width,tile.Height);
            g.Restore(state);
        }
        public void Dispose(){fixedPiece.Dispose();movingPiece.Dispose();}
    }
    private static void Stroke(Graphics g,Color color,float width,float x,float y,float xx,float yy){
        using(var pen=new Pen(color,width)){
            pen.StartCap=pen.EndCap=LineCap.Round;
            g.DrawLine(pen,x,y,xx,yy);
        }
    }
    private static void Twinkle(Graphics g,float x,float y,float radius,Color color){
        Stroke(g,color,1.5f,x-radius,y,x+radius,y);
        Stroke(g,color,1.5f,x,y-radius,x,y+radius);
    }
    private void TeamFront(Graphics g,int index,int level,double t,bool active){
        if(friends==null)return;
        // The penguin uses its clapstick and the fox uses its stamp even at the first desk.
        if(level>=4&&index!=4&&index!=5&&index!=0&&index!=1){
            var extra=costumes[8+index];
            float width=Math.Min(44,47f*extra.Width/extra.Height);
            Place(g,friends,extra,175,201,width);
        }
        switch(index){
            case 0:TeaRabbit(g,t,active);break;
            case 1:Raven(g,t,active);break;
            case 2:Koi(g,t,level>=4,active);break;
            case 3:Star(g,t,active);break;
            case 4:Archivist(g,t,active,level>=4);break;
            case 5:Director(g,t,active,level>=4);break;
            case 6:Bird(g,t,active);break;
            case 7:Hamster(g,t,active);break;
        }
    }
    private void TeaRabbit(Graphics g,double t,bool active){
        if(joints[0]==null)joints[0]=new Joint(friends,costumes[0],166,84,
            11,1,178,1,178,53,145,75,133,82,73,132,11,132);
        float hop=active?Math.Max(0,Wave(t*3)):0;
        float y=201-8*hop*hop;
        Ellipse(g,Color.FromArgb(60,130,61,38),27,223,14-4*hop,2);
        joints[0].Draw(g,27,y,42,3*Wave(t*3),-16*Wave(t*6));
        if(active)using(var steam=new Pen(Color.FromArgb(185,249,174,132),1.6f)){
            float h=178+3*Wave(t*3),dx=3*Wave(t*4);
            g.DrawBezier(steam,13,h+8,5+dx,h,17-dx,h,11,h-7);
        }
    }
    private void Raven(Graphics g,double t,bool active){
        float x=35+5*Wave(t*2),y=active?193+6*Wave(4*t):205;
        if(active){
            float scan=14*Wave(t*3);
            using(var beam=new SolidBrush(Color.FromArgb(83,255,151,19)))
                g.FillPolygon(beam,new[]{new PointF(x,y+4),new PointF(x+scan-8,219),new PointF(x+scan+8,219)});
            Stroke(g,Color.Orange,1.7f,x+scan-7,219,x+scan+7,219);
        }
        Place(g,friends,costumes[1],x,y,55,8*Wave(t*2));
        if(active)Ellipse(g,Color.FromArgb(155+(int)(98*Wave(9*t)),255,244,130),x+5,y+6,2.2f,2.2f);
    }
    private void Koi(Graphics g,double t,bool garden,bool active){
        if(joints[2]==null)joints[2]=new Joint(friends,costumes[2],761,176,
            627,42,766,42,772,122,758,160,769,192,755,232,723,284,627,284);
        double u=t+.06;
        float x=active?(garden?86:100)-(garden?54:68)*Wave(u+.25):31;
        float y=active?201+5*Wave(2*u):202;
        bool reverse=active&&Wave(u)<0;
        if(active){
            for(int i=0;i<3;i++){
                float k=(float)((t*5+i/3.0)%1),bx=x+(reverse?1:-1)*(18+12*k);
                if(bx>4&&bx<196)Ellipse(g,Color.FromArgb((int)(220*(1-k)),45,210,207),bx,y-14*k,2,2);
            }
        }
        joints[2].Draw(g,x,y,active?41+10*Math.Min(1,Math.Abs(Wave(u))*4):48,4*Wave(4*t),17*Wave(9*t),reverse);
    }
    private void Star(Graphics g,double t,bool active){
        float x=active?43+19*Wave(t):26,y=active?190+9*Wave(2*t):202;
        if(active)for(int i=1;i<=4;i++){
            double u=t-i*.046;
            Twinkle(g,43+19*Wave(u),190+9*Wave(2*u),5-i,Color.FromArgb(255-36*i,255,171,13));
        }
        Place(g,friends,costumes[3],x,y,43,13*Wave(t*3));
        if(active)Twinkle(g,x+15,y-14,3+2*Wave(t*5),Color.Gold);
    }
    private void Archivist(Graphics g,double t,bool active,bool large){
        if(joints[4]==null)joints[4]=new Joint(friends,costumes[4],126,564,
            11,426,111,426,115,453,132,483,147,495,144,528,129,547,140,582,160,615,11,617);
        float hit=active?(float)Math.Pow(Math.Max(0,Wave(3*t)),4):0;
        joints[4].Draw(g,29,201+hit,41,2*Wave(t*3),11*Wave(6*t));
        float x=large?60:55,y=large?202:208;
        if(active)y-=10*(1-hit);
        Place(g,friends,costumes[12],x,y,large?32:21);
        if(hit>.5f)Twinkle(g,x+12,216,4*hit,Color.MediumPurple);
    }
    private void Director(Graphics g,double t,bool active,bool large){
        if(joints[5]==null)joints[5]=new Joint(friends,costumes[13],358,1029,
            321,970,603,970,603,1027,322,1049);
        float close=active?Math.Max(0,Wave(t*4)):0;
        float x=large?60:53;
        Place(g,friends,costumes[5],25,201+1.8f*Wave(t*4),42,-4*Wave(t*2));
        joints[5].Draw(g,x,large?205:209,large?36:28,0,-34*close);
        if(active&&Wave(t*4+.25)<-.8f&&close<.1f){
            float xx=x+(large?20:13);
            Stroke(g,Color.Orange,2,xx-4,190,xx-1,185);
            Stroke(g,Color.Orange,2,xx,193,xx+4,191);
        }
    }
    private void Bird(Graphics g,double t,bool active){
        if(joints[6]==null)joints[6]=new Joint(friends,costumes[6],714,522,
            628,452,658,452,708,483,728,506,727,537,710,559,687,561,628,551);
        float jump=active?Math.Max(0,Wave(6*t)):0;
        Ellipse(g,Color.FromArgb(68,215,24,110),29,222,14-5*jump,2);
        joints[6].Draw(g,29,200-10*jump,43,7*Wave(3*t),18*Wave(t*9));
        if(!active)return;
        // Silent visual accents beside the microphone.
        for(int i=0;i<2;i++){
            float u=(float)((t*4+i*.5)%1),x=49+10*u+3*Wave(u),y=202-32*u;
            Color c=Color.FromArgb((int)(250*Math.Sin(u*Math.PI)),198,47,124);
            Ellipse(g,c,x,y,2.7f,2);
            Stroke(g,c,1.4f,x+2,y,x+2,y-8);
            Stroke(g,c,1.4f,x+2,y-8,x+5,y-5);
        }
    }
    private void Hamster(Graphics g,double t,bool active){
        if(joints[7]==null)joints[7]=new Joint(friends,costumes[7],1094,381,
            1023,313,1164,313,1164,348,1144,353,1110,368,1101,381,1088,381,1081,366,1045,351);
        joints[7].Draw(g,27,199+1.2f*Wave(t*6),43,2*Wave(3*t),16*Wave(4*t));
        if(!active)return;
        float x=35+4*Wave(t*3),y=210+1.5f*Wave(t*15),dx=9+2*Wave(t*6);
        Stroke(g,Color.FromArgb(99,53,44),3.8f,x,y,x+dx,y-13);
        Stroke(g,Color.Gold,2.2f,x+1,y-1,x+dx,y-13);
        Ellipse(g,Color.Tomato,x+dx,y-13,1.7f,1.7f);
        if(Wave(t*3)<-.45f){
            Stroke(g,Color.MediumSeaGreen,2.2f,49,178,52,182);
            Stroke(g,Color.MediumSeaGreen,2.2f,52,182,58,173);
        }
    }
}
