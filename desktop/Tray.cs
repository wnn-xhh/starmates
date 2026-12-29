using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net.Http;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Win32;

#pragma warning disable 0649 // Public fields populated by JavaScriptSerializer
internal class PetConfig {
    public bool enabled, dialogue, crowns, pass, fullScreen, paused, powerSave;
    public bool showNames=true;
    public bool facilities=true,recordBonds=true;
    public string visits="normal";
    public int size, opacity;
    public string mode, area;
}
internal class Pet {
    public string id, name, color, status, action, line, model;
    public string[] tapLines;
    public int[] desk;
    public int count, active, waiting, level, round, item, minutes;
    public string phase;
    public int signalClip;
    public int[][] scout;
    public long signalAt;
    public long changed, finished, leave;
    public long serial, tokens, until;
}
internal class Duet {
    public int pair=0,until=5720;
    public string left;
    public bool reverse;
    public int[] times;
}
internal sealed class Performance {
    public float stride=.04f,bounce=1.5f;
    public int delay=0,lead=0,enter=1880,hold=2500,exit=4660,cue=0,response=0,feature=0;
    internal static readonly Performance Fallback=new Performance();
}

internal class Visit {
    public int gift;
    public Duet duet;
    public Performance[] beats;
    public bool personal=false;
    public string kind, from, to;
    public long start, end;
    public string[] lines;
}
internal class Scene {
    public PetConfig settings;
    public Pet[] pets;
    public Visit meeting;
    public string crown, demo;
    public int hiddenCount, packsVersion;
}

#pragma warning restore 0649
// The hidden dashboard keeps its HWND for activation broadcasts and the global shortcut.
internal sealed class TrayApplicationContext : ApplicationContext {
    private readonly DashboardWindow dashboard = new DashboardWindow();
    private readonly NotifyIcon tray = new NotifyIcon();
    // WinForms still uses the drop-down handle after Closed returns.
    // Both right-click entry points share the menu for the lifetime of the UI.
    private readonly Font menuFont = new Font("Microsoft YaHei UI", 9.5f);
    private readonly Font boldFont = new Font("Microsoft YaHei UI", 9.5f, FontStyle.Bold);
    private readonly ContextMenuStrip menu = new ContextMenuStrip {
        ShowImageMargin = true,
        ShowCheckMargin = false,
        Padding = new Padding(6, 6, 6, 6),
        DropShadowEnabled = true
    };
    private readonly System.Windows.Forms.Timer dismiss = new System.Windows.Forms.Timer { Interval=40 };
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int val, int size);
    private static void RoundDropDown(ToolStripDropDown dd){
        if(dd==null||!dd.IsHandleCreated)return;
        try{
            int round=2;
            DwmSetWindowAttribute(dd.Handle,33,ref round,sizeof(int));
            int border=ColorTranslator.ToWin32(Color.FromArgb(232,229,247));
            DwmSetWindowAttribute(dd.Handle,34,ref border,sizeof(int));
        }catch{}
    }
    private MouseButtons lastButtons;
    private Task visibilityUpdate=Task.CompletedTask;
    private Task networkUpdate=Task.CompletedTask;
    private HttpClient client;
    private CancellationTokenSource cancel;
    private Uri endpoint;
    private bool sleeping;
    private readonly PetWindow pets;
    private Scene scene;
    private bool hidden, hotkey, stopped;
    private const string Startup = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string Command = "StarMates";
    internal TrayApplicationContext(){
        MainForm=dashboard;
        pets=new PetWindow(ShowMenu,delegate{dashboard.Present(null);});
        pets.Performed+=async delegate(long start){
            if(!stopped)await Post("performed","start",start);
        };
        pets.VisibleChanged+=delegate{
            if(stopped||client==null)return;
            visibilityUpdate=ReportVisibility(client,visibilityUpdate,pets.Visible);
        };
        menu.Font = menuFont;
        menu.Renderer = new StarMatesMenuRenderer();
        menu.Opening+=delegate(object sender,System.ComponentModel.CancelEventArgs e){
            if(stopped){e.Cancel=true;return;}
            PopulateMenu();
            e.Cancel=false;
        };
        menu.Opened+=delegate{pets.MenuOpen(true);RoundDropDown(menu);lastButtons=Control.MouseButtons;dismiss.Start();};
        menu.Closed+=delegate{pets.MenuOpen(false);dismiss.Stop();};
        dismiss.Tick+=delegate{
            // Non-activating pets may not receive clicks sent to other windows.
            var buttons=Control.MouseButtons;
            if((buttons & ~lastButtons)!=0&&!OverMenu(menu,Cursor.Position))
                menu.Close(ToolStripDropDownCloseReason.AppClicked);
            lastButtons=buttons;
        };
        dashboard.ToggleHidden+=Toggle;
        dashboard.ExitRequested+=Stop;
        dashboard.Started+=delegate(Uri url){endpoint=url;Connect();};
        dashboard.PowerChanged+=delegate(bool suspend){
            // Windows can send both automatic and user resume for one wake-up.
            if(sleeping==suspend)return;
            sleeping=suspend;Connect();
        };
        try{NetworkChange.NetworkAvailabilityChanged+=NetworkChanged;}
        catch(NetworkInformationException){ /* Tool-provided retry events remain available. */ }
        dashboard.Show();
    }
    private void NetworkChanged(object sender,NetworkAvailabilityEventArgs e){
        try{
            dashboard.BeginInvoke((Action)delegate{
                if(!stopped&&client!=null)networkUpdate=ReportNetwork(client,networkUpdate,e.IsAvailable);
            });
        }catch(InvalidOperationException){ /* Window closing or not yet created. */ }
    }
    private async Task ReportNetwork(HttpClient source,Task previous,bool online){
        await previous;
        if(!stopped&&source==client)await Post("network","online",online);
    }
    private void Connect(){
        if(stopped)return;
        EndConnection();
        if(endpoint==null||sleeping){
            scene=null;pets.Disconnect();
            return;
        }
        if(!tray.Visible){
            hotkey=dashboard.BindShortcut();
            tray.Icon=dashboard.Icon;
            tray.Text="伴工室 · StarMates";
            tray.DoubleClick+=delegate{dashboard.Present(null);};
            tray.ContextMenuStrip=menu;
            tray.Visible=true;
        }
        client=new HttpClient(new HttpClientHandler{UseProxy=false}){BaseAddress=endpoint,Timeout=TimeSpan.FromSeconds(15)};
        cancel=new CancellationTokenSource();
        try{networkUpdate=ReportNetwork(client,Task.CompletedTask,NetworkInterface.GetIsNetworkAvailable());}
        catch(NetworkInformationException){networkUpdate=Task.CompletedTask;}
        Listen(client,cancel.Token);
    }
    private void Toggle(){hidden=!hidden;pets.RefreshVisibility(hidden);}
    private async Task ReportVisibility(HttpClient source,Task previous,bool visible){
        await previous;
        if(!stopped&&source==client)await Post("visibility","visible",visible);
    }
    private async void Change(string key,object val){await Post("settings",key,val);}
    private async Task Post(string route,string key,object val){
        if(client==null)return;
        try{
            var body="{\""+key+"\":"+new JavaScriptSerializer().Serialize(val)+"}";
            using(var content=new StringContent(body,Encoding.UTF8)){
                content.Headers.ContentType=new System.Net.Http.Headers.MediaTypeHeaderValue("application/json");
                using(var request=new HttpRequestMessage(HttpMethod.Post,"api/pet/"+route)){
                    request.Headers.Add("Origin",client.BaseAddress.GetLeftPart(UriPartial.Authority));
                    request.Content=content;
                    using(var response=await client.SendAsync(request,cancel.Token)) response.EnsureSuccessStatusCode();
                }
            }
        }catch(Exception){if(!stopped&&route=="settings")tray.ShowBalloonTip(3000,"伴工室","设置未保存，请重试。",ToolTipIcon.Warning);}
    }
    private async void Listen(HttpClient source,CancellationToken token){
        var json=new JavaScriptSerializer();
        while(!token.IsCancellationRequested){
            try{
                using(var response=await source.GetAsync("api/live",HttpCompletionOption.ResponseHeadersRead,token)){
                    response.EnsureSuccessStatusCode();
                    using(var r=new StreamReader(await response.Content.ReadAsStreamAsync(),Encoding.UTF8)){
                        // Heartbeats are 15 s apart. A half-open stream can otherwise
                        // freeze forever after Windows resumes from sleep.
                        using(var timeout=CancellationTokenSource.CreateLinkedTokenSource(token))
                        using(timeout.Token.Register(response.Dispose))
                        while(!timeout.IsCancellationRequested){
                            timeout.CancelAfter(45000);
                            string line=await r.ReadLineAsync();
                            timeout.CancelAfter(Timeout.Infinite);
                            if(line==null)break;
                            if(timeout.IsCancellationRequested||!line.StartsWith("data: "))continue;
                            var next=json.Deserialize<Scene>(line.Substring(6));
                            if(next==null||next.settings==null||next.pets==null)continue;
                            pets.UpdateScene(next,hidden);
                            scene=next;
                        }
                    }
                }
            }catch(Exception ex){System.Diagnostics.Trace.WriteLine(ex.GetType().Name);}
            if(!token.IsCancellationRequested){pets.Disconnect();await Task.Delay(2000);}
        }
    }
    private static ToolStripMenuItem Item(ToolStripItemCollection items,string name,bool check,Action action){
        var item=new ToolStripMenuItem(name){
            Checked=check,
            AutoSize=true,
            Padding=new Padding(2,4,10,4),
            Margin=new Padding(0,1,0,1)
        };
        item.Click+=delegate{action();};
        items.Add(item);
        return item;
    }
    private ToolStripMenuItem SubMenu(ToolStripItemCollection items,string name,string key=null){
        var sub=new ToolStripMenuItem(name){
            AutoSize=true,
            Padding=new Padding(2,4,10,4),
            Margin=new Padding(0,1,0,1)
        };
        if(key!=null)sub.Name=key;
        var dd=sub.DropDown as ToolStripDropDownMenu;
        if(dd!=null){
            dd.ShowImageMargin=true;
            dd.ShowCheckMargin=false;
            dd.Padding=new Padding(6,6,6,6);
            dd.Font=menuFont;
            dd.Opened+=delegate{RoundDropDown(dd);};
        }
        items.Add(sub);
        return sub;
    }
    private static bool OverMenu(ToolStripDropDown root,Point point){
        if(root.Bounds.Contains(point))return true;
        foreach(ToolStripItem item in root.Items){
            var sub=item as ToolStripDropDownItem;
            if(sub!=null&&sub.HasDropDownItems&&sub.DropDown.Visible&&OverMenu(sub.DropDown,point))return true;
        }
        return false;
    }
    private void ShowMenu(){
        if(stopped)return;
        if(menu.Visible){menu.Close();return;}
        menu.Show(Cursor.Position);
    }
    private void PopulateMenu(){
        var items=menu.Items;
        // Refresh checked states and monitor list only after the previous close has finished.
        for(int i=items.Count-1;i>=0;i--)items[i].Dispose();
        var open=Item(items,"打开伴工室",false,delegate{dashboard.Present("overview");});
        open.Font=boldFont;
        var pages=SubMenu(items,"快捷页面");
        Item(pages.DropDownItems,"成员图鉴",false,delegate{dashboard.Present("crew");});
        Item(pages.DropDownItems,"伙伴排行",false,delegate{dashboard.Present("ranking");});
        Item(pages.DropDownItems,"桌宠小剧场",false,delegate{dashboard.Present("office");});
        Item(pages.DropDownItems,"偏好设置",false,delegate{dashboard.Present("settings");});
        if(scene!=null){
            var s=scene.settings;
            items.Add(new ToolStripSeparator());
            var range=SubMenu(items,"活动范围","range");
            Item(range.DropDownItems,"任务栏",s.area=="taskbar",()=>Change("area","taskbar"));
            Item(range.DropDownItems,"固定位置",s.area=="fixed",()=>Change("area","fixed"));
            Item(range.DropDownItems,"桌面活动",s.area=="free",()=>Change("area","free"));
            var look=SubMenu(items,"外观与屏幕");
            var size=SubMenu(look.DropDownItems,"角色大小");
            foreach(int value in new int[]{50,75,100,125,150}){
                int n=value;Item(size.DropDownItems,n+"%",s.size==n,()=>Change("size",n));
            }
            var opacity=SubMenu(look.DropDownItems,"透明度");
            foreach(int value in new int[]{40,60,80,100}){
                int n=value;Item(opacity.DropDownItems,n+"%",s.opacity==n,()=>Change("opacity",n));
            }
            var screens=SubMenu(look.DropDownItems,"显示器");
            foreach(var display in Screen.AllScreens){
                var selected=display;
                Item(screens.DropDownItems,selected.DeviceName,pets.Display.DeviceName==selected.DeviceName,()=>pets.MoveTo(selected));
            }
            var opts=SubMenu(items,"桌宠选项","petOptions");
            var visits=SubMenu(opts.DropDownItems,"伙伴串门","visits");
            Item(visits.DropDownItems,"活泼 · 1～3 分钟",s.visits=="playful",()=>Change("visits","playful"));
            Item(visits.DropDownItems,"自然 · 5～10 分钟",s.visits=="normal",()=>Change("visits","normal"));
            Item(visits.DropDownItems,"安静 · 原地互动",s.visits=="quiet",()=>Change("visits","quiet"));
            Item(visits.DropDownItems,"关闭自动互动",s.visits=="off",()=>Change("visits","off"));
            Item(opts.DropDownItems,"记录伙伴关系",s.recordBonds,()=>Change("recordBonds",!s.recordBonds)).Name="recordBonds";
            Item(opts.DropDownItems,"省电模式",s.powerSave,()=>Change("powerSave",!s.powerSave));
            Item(opts.DropDownItems,"互动时摆出公共设施",s.facilities,()=>Change("facilities",!s.facilities));
            Item(opts.DropDownItems,"显示桌宠名称",s.showNames,()=>Change("showNames",!s.showNames)).Name="showNames";
            Item(opts.DropDownItems,"显示台词",s.dialogue,()=>Change("dialogue",!s.dialogue));
            Item(opts.DropDownItems,"显示皇冠",s.crowns,()=>Change("crowns",!s.crowns));
            Item(opts.DropDownItems,"鼠标穿透",s.pass,()=>Change("pass",!s.pass));
            Item(opts.DropDownItems,"全屏自动隐藏",s.fullScreen,()=>Change("fullScreen",!s.fullScreen));
            Item(opts.DropDownItems,"暂停动画",s.paused,()=>Change("paused",!s.paused));
            opts.DropDownItems.Add(new ToolStripSeparator());
            Item(opts.DropDownItems,"重新加载角色包",false,pets.Reload);
            Item(items,(hidden?"恢复显示":"暂时隐藏")+(hotkey?"    Ctrl+Alt+H":""),false,Toggle);
            Item(items,s.enabled?"关闭桌宠":"启用桌宠",false,delegate{hidden=false;Change("enabled",!s.enabled);});
        }
        items.Add(new ToolStripSeparator());
        bool auto=false;
        using(var key=Registry.CurrentUser.OpenSubKey(Startup))if(key!=null)auto=key.GetValue(Command)!=null;
        Item(items,"开机自启动",auto,delegate{
            try{
                using(var key=Registry.CurrentUser.CreateSubKey(Startup)){
                    if(auto)key.DeleteValue(Command,false);
                    else key.SetValue(Command,"\""+Application.ExecutablePath+"\" --tray");
                }
            }catch(Exception){tray.ShowBalloonTip(3000,"伴工室","无法更改开机启动设置。",ToolTipIcon.Warning);}
        });
        var quit=Item(items,"退出伴工室",false,dashboard.Quit);
        quit.Tag="danger";
    }
    private void EndConnection(){
        if(client==null)return;
        var old=client;client=null;
        cancel.Cancel();cancel.Dispose();old.Dispose();
        visibilityUpdate=Task.CompletedTask;
    }
    private void Stop(){
        if(stopped)return;
        NetworkChange.NetworkAvailabilityChanged-=NetworkChanged;
        stopped=true;EndConnection();
        tray.Visible=false;tray.Dispose();
    }
    protected override void Dispose(bool disposing){
        if(disposing){
            Stop();
            // FormClosing may run while Application.Exit enumerates open forms.
            // Release the other windows once the message loop has unwound.
            dismiss.Dispose();menu.Dispose();menuFont.Dispose();boldFont.Dispose();pets.Dispose();dashboard.Dispose();
        }
        base.Dispose(disposing);
    }
}

internal sealed class StarMatesMenuRenderer : ToolStripProfessionalRenderer {
    private static readonly Color Bg = Color.FromArgb(255, 255, 255);
    private static readonly Color BorderCol = Color.FromArgb(232, 229, 247);
    private static readonly Color HoverBg = Color.FromArgb(255, 240, 246);
    private static readonly Color DangerHoverBg = Color.FromArgb(255, 236, 240);
    private static readonly Color Ink = Color.FromArgb(48, 47, 86);
    private static readonly Color HoverInk = Color.FromArgb(196, 61, 118);
    private static readonly Color DangerInk = Color.FromArgb(214, 52, 86);
    private static readonly Color AccentPink = Color.FromArgb(237, 97, 153);
    private static readonly Color SepCol = Color.FromArgb(240, 238, 249);
    private static readonly Color ArrowCol = Color.FromArgb(152, 146, 184);

    internal StarMatesMenuRenderer() : base(new FlatColors()) { RoundedEdges = false; }

    private sealed class FlatColors : ProfessionalColorTable {
        public override Color ToolStripDropDownBackground { get { return Bg; } }
        public override Color ImageMarginGradientBegin { get { return Bg; } }
        public override Color ImageMarginGradientMiddle { get { return Bg; } }
        public override Color ImageMarginGradientEnd { get { return Bg; } }
        public override Color MenuBorder { get { return BorderCol; } }
    }

    private static GraphicsPath RoundedRect(Rectangle r, int radius){
        var path=new GraphicsPath();
        int d=radius*2;
        path.AddArc(r.X,r.Y,d,d,180,90);
        path.AddArc(r.Right-d,r.Y,d,d,270,90);
        path.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);
        path.AddArc(r.X,r.Bottom-d,d,d,90,90);
        path.CloseFigure();
        return path;
    }

    protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e){
        using(var pen=new Pen(BorderCol)){
            var r=e.AffectedBounds;
            e.Graphics.DrawRectangle(pen,r.X,r.Y,r.Width-1,r.Height-1);
        }
    }

    protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e){
        if(!e.Item.Selected||!e.Item.Enabled)return;
        e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
        var rect=new Rectangle(2,1,e.Item.Bounds.Width-4,e.Item.Bounds.Height-2);
        bool danger=object.Equals(e.Item.Tag,"danger");
        using(var path=RoundedRect(rect,7))
        using(var brush=new SolidBrush(danger?DangerHoverBg:HoverBg)){
            e.Graphics.FillPath(brush,path);
        }
    }

    protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e){
        bool danger=object.Equals(e.Item.Tag,"danger");
        e.TextColor=e.Item.Selected?(danger?DangerInk:HoverInk):(danger?Color.FromArgb(176,66,94):Ink);
        base.OnRenderItemText(e);
    }

    protected override void OnRenderItemCheck(ToolStripItemImageRenderEventArgs e){
        e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
        var r=e.ImageRectangle;
        int cx=r.X+r.Width/2, cy=r.Y+r.Height/2;
        using(var bg=new SolidBrush(Color.FromArgb(255,235,244)))
        using(var pen=new Pen(AccentPink,2f){StartCap=LineCap.Round,EndCap=LineCap.Round,LineJoin=LineJoin.Round}){
            e.Graphics.FillEllipse(bg,cx-9,cy-9,18,18);
            e.Graphics.DrawLines(pen,new Point[]{
                new Point(cx-4,cy),
                new Point(cx-1,cy+3),
                new Point(cx+5,cy-3)
            });
        }
    }

    protected override void OnRenderArrow(ToolStripArrowRenderEventArgs e){
        e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
        var r=e.ArrowRectangle;
        int cx=r.X+r.Width/2, cy=r.Y+r.Height/2;
        using(var pen=new Pen(e.Item.Selected?HoverInk:ArrowCol,1.6f){StartCap=LineCap.Round,EndCap=LineCap.Round}){
            e.Graphics.DrawLines(pen,new Point[]{
                new Point(cx-2,cy-4),
                new Point(cx+2,cy),
                new Point(cx-2,cy+4)
            });
        }
    }

    protected override void OnRenderSeparator(ToolStripSeparatorRenderEventArgs e){
        int y=e.Item.Height/2;
        using(var pen=new Pen(SepCol)){
            e.Graphics.DrawLine(pen,10,y,e.Item.Width-10,y);
        }
    }
}
