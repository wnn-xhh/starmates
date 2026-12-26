using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("伴工室 · StarMates")]
[assembly: AssemblyDescription("伴工室 · AI 桌宠与本机用量看板")]
[assembly: AssemblyProduct("StarMates")]

internal static class Program
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int RegisterWindowMessage(string name);
    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr window, int message, IntPtr wParam, IntPtr lParam);
    internal static readonly int ActivateMessage = RegisterWindowMessage("StarMates.Show.492F2216");

    [STAThread]
    private static void Main()
    {
        Mutex update;
        if (Mutex.TryOpenExisting(UpdatePackage.UpdateMutex, out update))
        {
            update.Dispose();
            return;
        }
        bool first;
        using (var guard = new Mutex(true, @"Local\StarMates.Desktop.492F2216", out first))
        {
            if (!first)
            {
                PostMessage(new IntPtr(0xffff), ActivateMessage, IntPtr.Zero, IntPtr.Zero);
                return;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var app = new TrayApplicationContext()) Application.Run(app);
            GC.KeepAlive(guard);
        }
    }
}

internal sealed class DashboardWindow : Form
{
    private readonly string userData = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "StarMates");
    // Null detaches listeners from a failed process before a new port is selected.
    internal event Action<Uri> Started;
    internal event Action<bool> PowerChanged;
    internal event Action ToggleHidden;
    internal event Action ExitRequested;
    private bool hotKey;
    private readonly System.Windows.Forms.Timer releaseWeb = new System.Windows.Forms.Timer { Interval=30000 };
    private string lastPage;
    private bool opening;
    private readonly Label status = new Label();
    private readonly Panel body = new Panel();
    private readonly TitleBar titleBar;
    private Process service;
    private Uri localUrl;
    private WebView2 web;
    private bool closing;
    private volatile bool ready;
    private readonly Stopwatch uptime=new Stopwatch();
    private int retries;
    private bool recovering;

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    private struct NCCALCSIZE_PARAMS { public RECT r0, r1, r2; public IntPtr lppos; }
    [StructLayout(LayoutKind.Sequential)]
    private struct MARGINS { public int Left, Right, Top, Bottom; }
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int val, int size);
    [DllImport("dwmapi.dll")] private static extern int DwmExtendFrameIntoClientArea(IntPtr hwnd, ref MARGINS margins);
    [DllImport("user32.dll")] private static extern bool ReleaseCapture();
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hwnd, int msg, IntPtr wp, IntPtr lp);
    [DllImport("user32.dll")] private static extern int GetSystemMetrics(int index);

    internal DashboardWindow()
    {
        Text = "伴工室 · StarMates";
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1280, 880);
        MinimumSize = new Size(550, 440);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(245, 245, 255);
        Font = new Font("Microsoft YaHei UI", 10);
        Padding = new Padding(0);

        titleBar = new TitleBar(this, Icon, Text, delegate {
            ReleaseCapture();
            SendMessage(Handle, 0x00A1, new IntPtr(2), IntPtr.Zero);
        }, delegate {
            WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized;
        });

        body.Dock = DockStyle.Fill;
        body.BackColor = BackColor;
        status.Dock = DockStyle.Fill;
        status.TextAlign = ContentAlignment.MiddleCenter;
        status.ForeColor = Color.FromArgb(90, 86, 128);
        status.Text = "正在打开伴工室…";
        body.Controls.Add(status);
        Controls.Add(body);
        Controls.Add(titleBar);
        Shown += async delegate
        {
            await StartDashboard();
            if (ready && !closing && !File.Exists(Path.Combine(Application.StartupPath,"preview.flag")))
                await DesktopUpdate.Check(this, userData, Quit);
        };
        releaseWeb.Tick+=delegate{
            releaseWeb.Stop();
            if(Visible||web==null||opening)return;
            if(web.Source!=null)lastPage=web.Source.Fragment.TrimStart('#');
            body.Controls.Remove(web);web.Dispose();web=null;
        };
        FormClosing += delegate(object sender, FormClosingEventArgs e) {
            if (!closing && (ready||recovering) && e.CloseReason == CloseReason.UserClosing) {
                e.Cancel = true;
                Hide();
                releaseWeb.Start();
                return;
            }
            closing = true;
            releaseWeb.Dispose();
            if (hotKey) UnregisterHotKey(Handle, 61);
            if (ExitRequested != null) ExitRequested();
            StopService();
        };
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        try {
            int round = 2; // DWMWCP_ROUND (Windows 11 rounded corners)
            DwmSetWindowAttribute(Handle, 33, ref round, sizeof(int));
            int borderColor = ColorTranslator.ToWin32(Color.FromArgb(230, 227, 247));
            DwmSetWindowAttribute(Handle, 34, ref borderColor, sizeof(int));
            var m = new MARGINS { Top = 1 };
            DwmExtendFrameIntoClientArea(Handle, ref m);
        } catch { }
    }

    protected override void OnSizeChanged(EventArgs e)
    {
        base.OnSizeChanged(e);
        if (titleBar != null) titleBar.UpdateState(WindowState == FormWindowState.Maximized);
    }

    [DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr hwnd,int id,uint modifiers,uint key);
    [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr hwnd,int id);
    internal bool BindShortcut() { return hotKey=RegisterHotKey(Handle,61,0x4003,(uint)Keys.H); }
    internal void Quit(){closing=true;Close();}
    internal async void Present(string page){
        releaseWeb.Stop();
        if(WindowState==FormWindowState.Minimized) WindowState=FormWindowState.Normal;
        Show(); Activate();
        if(!ready){if(page!=null)lastPage=page;return;}
        if(ready&&web==null&&!opening&&body.Controls.Count==1){
            if(page==null)page=lastPage;
            await OpenDashboard();
            if(closing||web==null)return;
        }
        if (page!=null && localUrl!=null) {
            var url=new Uri(localUrl,"#"+page);
            if (web!=null && web.CoreWebView2!=null) web.Source=url;
            else OpenExternal(url.AbsoluteUri);
        }
    }

    protected override void WndProc(ref Message message)
    {
        if(message.Msg==0x0218 && PowerChanged!=null && !closing){ // WM_POWERBROADCAST
            int code=message.WParam.ToInt32();
            if(code==4||code==18||code==7)PowerChanged(code==4);
        }
        if (message.Msg == 0x0083 && message.WParam != IntPtr.Zero) // WM_NCCALCSIZE
        {
            var p = (NCCALCSIZE_PARAMS)Marshal.PtrToStructure(message.LParam, typeof(NCCALCSIZE_PARAMS));
            int padX = GetSystemMetrics(32) + GetSystemMetrics(92); // SM_CXFRAME + SM_CXPADDEDBORDER
            int padY = GetSystemMetrics(33) + GetSystemMetrics(92); // SM_CYFRAME + SM_CXPADDEDBORDER
            // Keep native invisible resize borders on left, right and bottom so WebView2 never blocks resizing.
            p.r0.Left += padX;
            p.r0.Right -= padX;
            p.r0.Bottom -= padY;
            if (WindowState == FormWindowState.Maximized) p.r0.Top += padY;
            Marshal.StructureToPtr(p, message.LParam, false);
            message.Result = IntPtr.Zero;
            return;
        }
        if (message.Msg == 0x0084) // WM_NCHITTEST
        {
            base.WndProc(ref message);
            if ((int)message.Result == 1 && WindowState != FormWindowState.Maximized)
            {
                int l = message.LParam.ToInt32();
                Point pt = PointToClient(new Point((short)(l & 0xFFFF), (short)((l >> 16) & 0xFFFF)));
                const int grip = 6;
                bool left = pt.X < grip, right = pt.X >= ClientSize.Width - grip;
                bool top = pt.Y < grip, bottom = pt.Y >= ClientSize.Height - grip;
                if (top && left) message.Result = new IntPtr(13);
                else if (top && right) message.Result = new IntPtr(14);
                else if (bottom && left) message.Result = new IntPtr(16);
                else if (bottom && right) message.Result = new IntPtr(17);
                else if (left) message.Result = new IntPtr(10);
                else if (right) message.Result = new IntPtr(11);
                else if (top) message.Result = new IntPtr(12);
                else if (bottom) message.Result = new IntPtr(15);
            }
            return;
        }
        if (message.Msg == Program.ActivateMessage) Present(null);
        if (message.Msg == 0x0312 && ToggleHidden!=null) ToggleHidden();
        base.WndProc(ref message);
    }

    private async void RecoverService(Process failed)
    {
        if(closing||failed!=service||!ready||recovering)return;
        ready=false;recovering=true;
        if(uptime.ElapsedMilliseconds>=60000)retries=0;
        if(Started!=null)Started(null);
        StopService();
        if(web!=null&&!opening){
            if(web.Source!=null)lastPage=web.Source.Fragment.TrimStart('#');
            body.Controls.Remove(web);web.Dispose();web=null;
        }
        status.Text="正在重新连接伙伴…";
        while(!closing&&!ready&&retries<3){
            await Task.Delay(1000<<retries++);
            if(!closing)await StartDashboard(true);
        }
        recovering=false;
        if(closing)return;
        if(!ready){
            status.Text="暂时连不上伙伴，请重新打开伴工室。";
            Show();return;
        }
        if(Visible&&!opening&&web==null&&body.Controls.Count==1)Present(lastPage);
    }

    private async Task StartDashboard(bool restart=false)
    {
        try
        {
            Directory.CreateDirectory(userData);
            string portFile = Path.Combine(userData, "port.txt");
            if (!File.Exists(portFile)){
                var oldPort = Path.Combine(Path.GetDirectoryName(userData), "DeskMates", "port.txt");
                if (File.Exists(oldPort)) File.Copy(oldPort, portFile);
            }
            int port;
            if (!File.Exists(portFile) || !int.TryParse(File.ReadAllText(portFile), out port) || port < 1024 || port > 65535)
                port = 4317;
            string app = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
            var start = new ProcessStartInfo(Path.Combine(app, "node.exe"), "server.mjs");
            start.WorkingDirectory = app;
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            start.RedirectStandardOutput = true;
            start.RedirectStandardError = true;
            start.RedirectStandardInput = true;
            start.EnvironmentVariables["PORT"] = port.ToString();
            start.EnvironmentVariables["STARMATES_DESKTOP"] = "1";
            string previewPacks = Path.Combine(Application.StartupPath, "characters");
            if (File.Exists(Path.Combine(Application.StartupPath, "preview.flag")) && Directory.Exists(previewPacks))
                start.EnvironmentVariables["STARMATES_PREVIEW_PACKS"] = previewPacks;
            else
                start.EnvironmentVariables.Remove("STARMATES_PREVIEW_PACKS");
            start.EnvironmentVariables.Remove("NODE_OPTIONS");
            service = new Process { StartInfo = start, EnableRaisingEvents = true };
            var child=service;
            service.Exited += delegate
            {
                if (!IsHandleCreated) return;
                try { BeginInvoke(new Action(delegate { RecoverService(child); })); }
                catch (InvalidOperationException) { }
            };
            service.Start();
            service.BeginErrorReadLine();
            var line = service.StandardOutput.ReadLineAsync();
            if (await Task.WhenAny(line, Task.Delay(20000)) != line)
                throw new IOException("本机服务启动超时。");
            if (closing) return;
            string result = await line;
            if(closing||child!=service)return;
            const string prefix = "StarMates  ";
            if (child.HasExited || result == null || !result.StartsWith(prefix, StringComparison.Ordinal) ||
                !Uri.TryCreate(result.Substring(prefix.Length), UriKind.Absolute, out localUrl) ||
                localUrl.Scheme != "http" || localUrl.Host != "127.0.0.1")
                throw new IOException("本机服务未能启动，请检查安装文件和本机端口。");
            File.WriteAllText(portFile, localUrl.Port.ToString());
            uptime.Restart();
            ready = true;
            if (Started!=null) Started(localUrl);
            if(restart)return;
            if (Array.IndexOf(Environment.GetCommandLineArgs(),"--tray")>=0) Hide();
            else await OpenDashboard();
        }
        catch (Exception error)
        {
            if (closing) return;
            if(ready&&Started!=null)Started(null);
            ready=false;
            StopService();
            status.Text = "启动失败\n" + error.Message;
        }
    }

    private async Task OpenDashboard()
    {
        opening=true;
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(userData, "WebView"), null);
            if (closing||!ready) return;
            web = new WebView2 { Dock = DockStyle.Fill };
            body.Controls.Add(web);
            web.BringToFront();
            await web.EnsureCoreWebView2Async(env);
            if (closing) return;
            if(!ready){body.Controls.Remove(web);web.Dispose();web=null;return;}
            web.CoreWebView2.Settings.AreDevToolsEnabled = false;
            web.CoreWebView2.Settings.IsStatusBarEnabled = false;
            web.CoreWebView2.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e)
            {
                e.Handled = true;
                OpenExternal(e.Uri);
            };
            web.CoreWebView2.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e)
            {
                Uri target;
                if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out target) ||
                    target.GetLeftPart(UriPartial.Authority) != localUrl.GetLeftPart(UriPartial.Authority))
                { e.Cancel = true; OpenExternal(e.Uri); }
            };
            web.Source = localUrl;
        }
        catch (Exception)
        {
            if (closing) return;
            if (web != null) { body.Controls.Remove(web); web.Dispose(); web=null; }
            if(!ready)return;
            status.Text = "已启用浏览器模式。使用看板期间请保持此窗口打开。";
            var open = new Button { Text = "打开伴工室", Dock = DockStyle.Bottom, Height = 52 };
            open.Click += delegate { OpenExternal(localUrl.AbsoluteUri); };
            body.Controls.Add(open);
            OpenExternal(localUrl.AbsoluteUri);
        }
        finally { opening=false; }
    }

    private void OpenExternal(string url)
    {
        Uri parsed;
        if (!Uri.TryCreate(url, UriKind.Absolute, out parsed) ||
            (parsed.Scheme != Uri.UriSchemeHttps && parsed.Scheme != Uri.UriSchemeHttp)) return;
        try { Process.Start(new ProcessStartInfo(parsed.AbsoluteUri) { UseShellExecute = true }); }
        catch (Exception e) { MessageBox.Show(this, e.Message, "无法打开浏览器"); }
    }

    private void StopService()
    {
        if (service == null) return;
        try {
            if (!service.HasExited) {
                service.StandardInput.Close();
                if (!service.WaitForExit(1500)) service.Kill();
            }
        } catch (InvalidOperationException) { }
        finally { service.Dispose(); service = null; }
    }
}

internal sealed class TitleBar : Panel
{
    private readonly Form owner;
    private readonly Bitmap appIcon;
    private readonly string title;
    private readonly Font titleFont = new Font("Microsoft YaHei UI", 9.5f, FontStyle.Bold);
    private readonly CaptionButton maxBtn;

    internal TitleBar(Form owner, Icon icon, string text, Action onDrag, Action onToggleMax)
    {
        this.owner = owner;
        Height = 36;
        Dock = DockStyle.Top;
        DoubleBuffered = true;
        title = text;
        if (icon != null)
        {
            using (var raw = icon.ToBitmap())
                appIcon = new Bitmap(raw, new Size(18, 18));
        }

        var closeBtn = new CaptionButton(owner, 2, delegate { owner.Close(); });
        maxBtn = new CaptionButton(owner, 1, delegate { onToggleMax(); });
        var minBtn = new CaptionButton(owner, 0, delegate { owner.WindowState = FormWindowState.Minimized; });
        Controls.Add(minBtn);
        Controls.Add(maxBtn);
        Controls.Add(closeBtn);

        MouseDown += delegate(object s, MouseEventArgs e)
        {
            if (e.Button != MouseButtons.Left) return;
            if (e.Clicks == 2) onToggleMax();
            else onDrag();
        };
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x0084 && owner != null && owner.WindowState != FormWindowState.Maximized)
        {
            int l = m.LParam.ToInt32();
            Point pt = PointToClient(new Point((short)(l & 0xFFFF), (short)((l >> 16) & 0xFFFF)));
            if (pt.Y < 5 || pt.X < 6 || pt.X >= Width - 6)
            {
                m.Result = new IntPtr(-1); // HTTRANSPARENT -> let DashboardWindow handle top/corner resize
                return;
            }
        }
        base.WndProc(ref m);
    }

    internal void UpdateState(bool maximized)
    {
        maxBtn.Maximized = maximized;
        maxBtn.Invalidate();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        using (var bg = new LinearGradientBrush(ClientRectangle, Color.FromArgb(255, 252, 255), Color.FromArgb(245, 244, 255), 0f))
            g.FillRectangle(bg, ClientRectangle);
        using (var line = new Pen(Color.FromArgb(236, 234, 248)))
            g.DrawLine(line, 0, Height - 1, Width, Height - 1);
        int x = 14;
        if (appIcon != null)
        {
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.DrawImage(appIcon, x, (Height - 18) / 2, 18, 18);
            x += 25;
        }
        TextRenderer.DrawText(g, title, titleFont, new Rectangle(x, 0, Math.Max(0, Width - x - 140), Height),
            Color.FromArgb(48, 47, 86), TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            titleFont.Dispose();
            if (appIcon != null) appIcon.Dispose();
        }
        base.Dispose(disposing);
    }
}

internal sealed class CaptionButton : Control
{
    private readonly Form owner;
    private readonly int kind; // 0=min, 1=max, 2=close
    private readonly Action clickAction;
    private bool hover, down;
    internal bool Maximized;

    internal CaptionButton(Form owner, int kind, Action onClick)
    {
        this.owner = owner;
        this.kind = kind;
        clickAction = onClick;
        Dock = DockStyle.Right;
        Width = 42;
        Cursor = Cursors.Hand;
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.SupportsTransparentBackColor, true);
        BackColor = Color.Transparent;
        MouseEnter += delegate { hover = true; Invalidate(); };
        MouseLeave += delegate { hover = false; down = false; Invalidate(); };
        MouseDown += delegate(object s, MouseEventArgs e) { if (e.Button == MouseButtons.Left) { down = true; Invalidate(); } };
        MouseUp += delegate(object s, MouseEventArgs e) {
            bool fire = down && ClientRectangle.Contains(e.Location);
            down = false; Invalidate();
            if (fire && clickAction != null) clickAction();
        };
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x0084 && owner != null && owner.WindowState != FormWindowState.Maximized)
        {
            int l = m.LParam.ToInt32();
            Point pt = PointToClient(new Point((short)(l & 0xFFFF), (short)((l >> 16) & 0xFFFF)));
            if (pt.Y < 5 || (kind == 2 && pt.X >= Width - 6))
            {
                m.Result = new IntPtr(-1); // HTTRANSPARENT -> allow top & top-right corner resize
                return;
            }
        }
        base.WndProc(ref m);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        if (hover)
        {
            var r = new Rectangle(4, 4, Width - 8, Height - 8);
            Color fill = kind == 2
                ? (down ? Color.FromArgb(228, 66, 98) : Color.FromArgb(255, 92, 124))
                : (down ? Color.FromArgb(228, 223, 250) : Color.FromArgb(240, 237, 255));
            using (var path = new GraphicsPath())
            using (var b = new SolidBrush(fill))
            {
                int d = 14;
                path.AddArc(r.X, r.Y, d, d, 180, 90);
                path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
                path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
                path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
                path.CloseFigure();
                g.FillPath(b, path);
            }
        }
        Color fg = (kind == 2 && hover) ? Color.White : Color.FromArgb(90, 86, 126);
        int cx = Width / 2, cy = Height / 2;
        using (var pen = new Pen(fg, 1.4f) { StartCap = LineCap.Round, EndCap = LineCap.Round })
        {
            if (kind == 0)
            {
                g.DrawLine(pen, cx - 5, cy, cx + 5, cy);
            }
            else if (kind == 1)
            {
                if (Maximized)
                {
                    g.DrawRectangle(pen, cx - 5, cy - 3, 7, 7);
                    g.DrawLine(pen, cx - 3, cy - 5, cx + 4, cy - 5);
                    g.DrawLine(pen, cx + 4, cy - 5, cx + 4, cy + 2);
                }
                else
                {
                    g.DrawRectangle(pen, cx - 4, cy - 4, 8, 8);
                }
            }
            else
            {
                g.DrawLine(pen, cx - 4, cy - 4, cx + 4, cy + 4);
                g.DrawLine(pen, cx + 4, cy - 4, cx - 4, cy + 4);
            }
        }
    }
}
