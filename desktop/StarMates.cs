using System;
using System.Diagnostics;
using System.Drawing;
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
    internal event Action<Uri> Started;
    internal event Action ToggleHidden;
    internal event Action ExitRequested;
    private bool hotKey;
    private readonly System.Windows.Forms.Timer releaseWeb = new System.Windows.Forms.Timer { Interval=30000 };
    private string lastPage;
    private bool opening;
    private readonly Label status = new Label();
    private Process service;
    private Uri localUrl;
    private WebView2 web;
    private bool closing;
    private volatile bool ready;

    internal DashboardWindow()
    {
        Text = "伴工室 · StarMates";
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1280, 880);
        MinimumSize = new Size(550, 440);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(244, 246, 250);
        Font = new Font("Microsoft YaHei UI", 10);
        status.Dock = DockStyle.Fill;
        status.TextAlign = ContentAlignment.MiddleCenter;
        status.Text = "正在打开伴工室…";
        Controls.Add(status);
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
            Controls.Remove(web);web.Dispose();web=null;
        };
        FormClosing += delegate(object sender, FormClosingEventArgs e) {
            if (!closing && ready && e.CloseReason == CloseReason.UserClosing) {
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
    [DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr hwnd,int id,uint modifiers,uint key);
    [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr hwnd,int id);
    internal bool BindShortcut() { return hotKey=RegisterHotKey(Handle,61,0x4003,(uint)Keys.H); }
    internal void Quit(){closing=true;Close();}
    internal async void Present(string page){
        releaseWeb.Stop();
        if(WindowState==FormWindowState.Minimized) WindowState=FormWindowState.Normal;
        Show(); Activate();
        if(ready&&web==null&&!opening&&Controls.Count==1){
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
        if (message.Msg == Program.ActivateMessage) Present(null);
        if (message.Msg == 0x0312 && ToggleHidden!=null) ToggleHidden();
        base.WndProc(ref message);
    }

    private async Task StartDashboard()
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
            service.Exited += delegate
            {
                if (!ready || closing || !IsHandleCreated) return;
                try { BeginInvoke(new Action(delegate {
                    if (!closing) { MessageBox.Show(this, "本机采集服务已退出，请重新打开伴工室。", "伴工室"); Quit(); }
                })); } catch (InvalidOperationException) { }
            };
            service.Start();
            service.BeginErrorReadLine();
            var line = service.StandardOutput.ReadLineAsync();
            if (await Task.WhenAny(line, Task.Delay(20000)) != line)
                throw new IOException("本机服务启动超时。");
            if (closing) return;
            string result = await line;
            const string prefix = "StarMates  ";
            if (result == null || !result.StartsWith(prefix, StringComparison.Ordinal) ||
                !Uri.TryCreate(result.Substring(prefix.Length), UriKind.Absolute, out localUrl) ||
                localUrl.Scheme != "http" || localUrl.Host != "127.0.0.1")
                throw new IOException("本机服务未能启动，请检查安装文件和本机端口。");
            File.WriteAllText(portFile, localUrl.Port.ToString());
            ready = true;
            if (Started!=null) Started(localUrl);
            if (Array.IndexOf(Environment.GetCommandLineArgs(),"--tray")>=0) Hide();
            else await OpenDashboard();
        }
        catch (Exception error)
        {
            if (closing) return;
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
            if (closing) return;
            web = new WebView2 { Dock = DockStyle.Fill };
            Controls.Add(web);
            web.BringToFront();
            await web.EnsureCoreWebView2Async(env);
            if (closing) return;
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
            if (web != null) { Controls.Remove(web); web.Dispose(); web=null; }
            status.Text = "已启用浏览器模式。使用看板期间请保持此窗口打开。";
            var open = new Button { Text = "打开伴工室", Dock = DockStyle.Bottom, Height = 52 };
            open.Click += delegate { OpenExternal(localUrl.AbsoluteUri); };
            Controls.Add(open);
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
