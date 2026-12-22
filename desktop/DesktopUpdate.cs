using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal sealed class DesktopUpdate : Form
{
    private const string Project = "LHao-XIA/tokenscope";
    private const string Api = "https://gitee.com/api/v5/repos/" + Project + "/releases/latest";
    private static readonly HttpClient Client = new HttpClient(new HttpClientHandler {
        AllowAutoRedirect = false, UseCookies = false
    });

    internal sealed class Asset
    {
        public string name { get; set; }
        public string browser_download_url { get; set; }
    }
    internal sealed class Release
    {
        public string tag_name { get; set; }
        public string body { get; set; }
        public bool prerelease { get; set; }
        public bool draft { get; set; }
        public Asset[] assets { get; set; }

        internal string VersionName { get { return tag_name.Substring(1); } }
        internal string PackageName { get { return UpdatePackage.FileName(VersionName); } }
        internal string Url(string suffix)
        {
            return "https://gitee.com/" + Project + "/releases/download/" + tag_name + "/" + PackageName + suffix;
        }
    }

    internal static Release SelectRelease(string json, Version current)
    {
        var release = new JavaScriptSerializer().Deserialize<Release>(json);
        Version version;
        if (release == null || release.prerelease || release.draft || release.assets == null ||
            String.IsNullOrEmpty(release.tag_name) || !release.tag_name.StartsWith("v") ||
            !Version.TryParse(release.VersionName, out version) || version.Build < 0 || version.Revision >= 0 ||
            version.ToString(3) != release.VersionName ||
            version <= new Version(current.Major, current.Minor, current.Build)) return null;
        foreach (var suffix in new[] { "", ".sha256", ".sha256.sig" })
        {
            if (!release.assets.Any(a => a != null && a.name == release.PackageName + suffix &&
                a.browser_download_url == release.Url(suffix))) return null;
        }
        return release;
    }

    private static async Task Download(string address, Stream target, int maxBytes,
        CancellationToken token, IProgress<int> progress = null)
    {
        var uri = new Uri(address);
        for (int i = 0; i < 5; i++)
        {
            if (uri.Scheme != "https" || !uri.IsDefaultPort || !String.IsNullOrEmpty(uri.UserInfo) ||
                (uri.Host != "gitee.com" && !uri.Host.EndsWith(".gitee.com", StringComparison.OrdinalIgnoreCase)))
                throw new InvalidDataException("下载地址无效。");
            using (var response = await Client.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, token).ConfigureAwait(false))
            {
                if ((int)response.StatusCode >= 300 && (int)response.StatusCode < 400 && response.Headers.Location != null)
                {
                    uri = new Uri(uri, response.Headers.Location);
                    continue;
                }
                response.EnsureSuccessStatusCode();
                long length = response.Content.Headers.ContentLength ?? 0;
                if (length > maxBytes) throw new InvalidDataException("文件过大。");
                using (var stream = await response.Content.ReadAsStreamAsync().ConfigureAwait(false))
                using (token.Register(stream.Dispose))
                {
                    var buffer = new byte[65536];
                    int count, last = -1;
                    while ((count = await stream.ReadAsync(buffer, 0, buffer.Length, token).ConfigureAwait(false)) > 0)
                    {
                        if (target.Length + count > maxBytes) throw new InvalidDataException("文件过大。");
                        await target.WriteAsync(buffer, 0, count, token).ConfigureAwait(false);
                        if (progress != null && length > 0)
                        {
                            int percent = (int)Math.Min(100, target.Length * 100 / length);
                            if (percent != last) progress.Report(last = percent);
                        }
                    }
                    if (target.Length == 0 || (length > 0 && target.Length != length))
                        throw new InvalidDataException("下载未完成。");
                }
                return;
            }
        }
        throw new InvalidDataException("下载重定向次数过多。");
    }

    private static async Task<byte[]> ReadBytes(string address, int limit, CancellationToken token)
    {
        using (var memory = new MemoryStream())
        {
            await Download(address, memory, limit, token);
            return memory.ToArray();
        }
    }

    internal static async Task Check(Form owner, string userData, Action quit)
    {
        try
        {
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            var current = Assembly.GetExecutingAssembly().GetName().Version;
            string root = Path.Combine(userData, "updates");
            CleanOldDownloads(root);
            using (var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(12)))
            {
                var bytes = await ReadBytes(Api, 1024 * 1024, timeout.Token);
                var release = SelectRelease(System.Text.Encoding.UTF8.GetString(bytes), current);
                if (release == null || owner.IsDisposed || owner.Disposing) return;
                using (var dialog = new DesktopUpdate(release, current, root))
                    if (dialog.ShowDialog(owner) == DialogResult.OK) quit();
            }
        }
        catch (Exception error)
        {
            // An offline or incomplete release must not prevent the dashboard from opening.
            Trace.WriteLine(error.Message);
        }
    }

    private static void CleanOldDownloads(string root)
    {
        if (!Directory.Exists(root)) return;
        foreach (string dir in Directory.GetDirectories(root))
        {
            Guid id;
            if (!Guid.TryParseExact(Path.GetFileName(dir), "N", out id) ||
                (File.GetAttributes(dir) & FileAttributes.ReparsePoint) != 0 ||
                Directory.GetLastWriteTimeUtc(dir) > DateTime.UtcNow.AddDays(-1)) continue;
            try
            {
                foreach (var file in Directory.GetFiles(dir, "StarMates-Setup-*-windows-x64.exe*")) File.Delete(file);
                File.Delete(Path.Combine(dir, UpdatePackage.Helper));
                Directory.Delete(dir);
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    private readonly Button install = new Button();
    private readonly Button later = new Button();
    private readonly Label message = new Label();
    private readonly ProgressBar bar = new ProgressBar();
    private readonly CancellationTokenSource cancel = new CancellationTokenSource();
    private readonly Release release;
    private readonly string folder;

    private DesktopUpdate(Release available, Version current, string root)
    {
        release = available;
        folder = Path.Combine(root, Guid.NewGuid().ToString("N"));
        Text = "StarMates 更新";
        Font = new Font("Microsoft YaHei UI", 10);
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96, 96);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        StartPosition = FormStartPosition.CenterParent;
        MaximizeBox = MinimizeBox = ShowInTaskbar = false;
        BackColor = Color.White;
        ClientSize = new Size(500, 365);
        var heading = new Label { Text = "发现新版本  " + available.tag_name,
            Font = new Font(Font.FontFamily, 15, FontStyle.Bold), ForeColor = Color.FromArgb(23, 37, 60) };
        heading.SetBounds(22, 18, 450, 36);
        var notes = new TextBox { Text = (available.body ?? "").Trim().Replace("\r\n", "\n").Replace("\n", "\r\n"),
            Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, BorderStyle = BorderStyle.None,
            BackColor = Color.FromArgb(245, 247, 251), ForeColor = Color.FromArgb(50, 66, 88), TabStop = false };
        notes.SetBounds(24, 66, 452, 154);
        message.Text = "当前版本 " + current.ToString(3) + "。更新完成后将自动重新打开软件。";
        message.SetBounds(22, 234, 458, 47);
        bar.SetBounds(24, 280, 452, 6);
        bar.Visible = false;
        later.Text = "稍后再说";
        later.SetBounds(245, 305, 105, 39);
        later.DialogResult = DialogResult.Cancel;
        CancelButton = later;
        install.Text = "立即更新";
        install.SetBounds(360, 305, 116, 39);
        install.FlatStyle = FlatStyle.Flat;
        install.FlatAppearance.BorderSize = 0;
        install.BackColor = Color.FromArgb(41, 92, 224);
        install.ForeColor = Color.White;
        install.Click += async delegate { await Install(); };
        FormClosing += delegate { cancel.Cancel(); };
        Controls.AddRange(new Control[] { heading, notes, message, bar, later, install });
    }

    private async Task Install()
    {
        install.Enabled = false;
        install.Text = "正在下载";
        later.Text = "取消下载";
        bar.Visible = true;
        bar.Value = 0;
        message.Text = "正在获取发行签名和安装包…";
        try
        {
            Directory.CreateDirectory(folder);
            string setup = Path.Combine(folder, release.PackageName);
            using (var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancel.Token))
            {
                timeout.CancelAfter(TimeSpan.FromMinutes(5));
                var checksum = await ReadBytes(release.Url(".sha256"), 512, timeout.Token);
                var signature = await ReadBytes(release.Url(".sha256.sig"), 1024, timeout.Token);
                var progress = new Progress<int>(value => {
                    if (IsDisposed || cancel.IsCancellationRequested || install.Enabled) return;
                    bar.Value = value;
                    message.Text = "正在下载 " + release.tag_name + "   " + value + "%";
                });
                using (var file = new FileStream(setup, FileMode.Create, FileAccess.ReadWrite, FileShare.None))
                {
                    await Download(release.Url(""), file, 128 * 1024 * 1024, timeout.Token, progress);
                    timeout.Token.ThrowIfCancellationRequested();
                    file.Position = 0;
                    UpdatePackage.Verify(file, release.VersionName, checksum, signature);
                }
                File.WriteAllBytes(setup + ".sha256", checksum);
                File.WriteAllBytes(setup + ".sha256.sig", signature);
            }
            string helper = Path.Combine(folder, UpdatePackage.Helper);
            File.Copy(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, UpdatePackage.Helper), helper, true);
            var start = new ProcessStartInfo(helper, Process.GetCurrentProcess().Id + " " + release.VersionName);
            start.WorkingDirectory = folder;
            start.UseShellExecute = false;
            using (Process child = Process.Start(start))
                if (child == null) throw new IOException();
            DialogResult = DialogResult.OK;
        }
        catch (Exception error)
        {
            if (cancel.IsCancellationRequested) return;
            message.Text = error is InvalidDataException || error is System.Security.Cryptography.CryptographicException
                ? "更新包未通过校验，已停止安装。可以稍后重试。"
                : "下载或启动更新失败，请检查网络和磁盘空间后重试。";
            bar.Visible = false;
            install.Text = "重新尝试";
            install.Enabled = true;
            later.Text = "稍后再说";
        }
    }
}
