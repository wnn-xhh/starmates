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

[assembly: AssemblyTitle("TokenScope")]
[assembly: AssemblyDescription("本机 AI 用量与费用看板")]
[assembly: AssemblyProduct("TokenScope")]

internal static class Program
{
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int RegisterWindowMessage(string name);
    [DllImport("user32.dll")]
    private static extern bool PostMessage(IntPtr window, int message, IntPtr wParam, IntPtr lParam);
    internal static readonly int ActivateMessage = RegisterWindowMessage("TokenScope.Show.492F2216");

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
        using (var guard = new Mutex(true, @"Local\TokenScope.Desktop.492F2216", out first))
        {
            if (!first)
            {
                PostMessage(new IntPtr(0xffff), ActivateMessage, IntPtr.Zero, IntPtr.Zero);
                return;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new DashboardWindow());
            GC.KeepAlive(guard);
        }
    }
}

internal sealed class DashboardWindow : Form
{
    private readonly string userData = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TokenScope");
    private readonly Label status = new Label();
    private Process service;
    private Uri localUrl;
    private WebView2 web;
    private bool closing;
    private volatile bool ready;

    internal DashboardWindow()
    {
        Text = "TokenScope · 本机 AI 用量";
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1280, 880);
        MinimumSize = new Size(550, 440);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(244, 246, 250);
        Font = new Font("Microsoft YaHei UI", 10);
        status.Dock = DockStyle.Fill;
        status.TextAlign = ContentAlignment.MiddleCenter;
        status.Text = "正在启动本机用量看板…";
        Controls.Add(status);
        Shown += async delegate
        {
            await StartDashboard();
            if (ready && !closing) await DesktopUpdate.Check(this, userData);
        };
        FormClosing += delegate { closing = true; StopService(); };
    }

    protected override void WndProc(ref Message message)
    {
        if (message.Msg == Program.ActivateMessage)
        {
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Show();
            Activate();
        }
        base.WndProc(ref message);
    }

    private async Task StartDashboard()
    {
        try
        {
            Directory.CreateDirectory(userData);
            string portFile = Path.Combine(userData, "port.txt");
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
            start.EnvironmentVariables["TOKENSCOPE_DESKTOP"] = "1";
            start.EnvironmentVariables.Remove("NODE_OPTIONS");
            service = new Process { StartInfo = start, EnableRaisingEvents = true };
            service.Exited += delegate
            {
                if (!ready || closing || !IsHandleCreated) return;
                try { BeginInvoke(new Action(delegate {
                    if (!closing) { MessageBox.Show(this, "本机采集服务已退出，请重新打开 TokenScope。", "TokenScope"); Close(); }
                })); } catch (InvalidOperationException) { }
            };
            service.Start();
            service.BeginErrorReadLine();
            var line = service.StandardOutput.ReadLineAsync();
            if (await Task.WhenAny(line, Task.Delay(20000)) != line)
                throw new IOException("本机服务启动超时。");
            if (closing) return;
            string result = await line;
            const string prefix = "TokenScope  ";
            if (result == null || !result.StartsWith(prefix, StringComparison.Ordinal) ||
                !Uri.TryCreate(result.Substring(prefix.Length), UriKind.Absolute, out localUrl) ||
                localUrl.Scheme != "http" || localUrl.Host != "127.0.0.1")
                throw new IOException("本机服务未能启动，请检查安装文件和本机端口。");
            File.WriteAllText(portFile, localUrl.Port.ToString());
            ready = true;
            await OpenDashboard();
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
            if (web != null) { Controls.Remove(web); web.Dispose(); }
            status.Text = "已启用浏览器模式。使用看板期间请保持此窗口打开。";
            var open = new Button { Text = "打开用量看板", Dock = DockStyle.Bottom, Height = 52 };
            open.Click += delegate { OpenExternal(localUrl.AbsoluteUri); };
            Controls.Add(open);
            OpenExternal(localUrl.AbsoluteUri);
        }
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
