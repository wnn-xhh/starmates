using Microsoft.Win32;
using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Windows.Forms;

internal static class InstallUpdate
{
    private const string Registration = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\TokenScope";

    private static void CopyFiles(string source, string destination)
    {
        foreach (string name in UpdatePackage.Resource("installed-files.txt").Split(
            new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries))
        {
            var from = Path.Combine(source, name);
            if (!File.Exists(from)) continue;
            var to = Path.Combine(destination, name);
            Directory.CreateDirectory(Path.GetDirectoryName(to));
            File.Copy(from, to, true);
        }
    }

    private static void Apply(string folder, string version, RegistryKey registration)
    {
        string setup = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, UpdatePackage.FileName(version));
        string old = (string)registration.GetValue("DisplayVersion");
        if (new Version(version) <= new Version(old)) return;
        string backup = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "backup-" + Guid.NewGuid().ToString("N"));
        // Hold the verified file open without write/delete sharing until the installer exits.
        using (var file = new FileStream(setup, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            UpdatePackage.Verify(file, version, File.ReadAllBytes(setup + ".sha256"), File.ReadAllBytes(setup + ".sha256.sig"));
            CopyFiles(folder, backup);
            try
            {
                var start = new ProcessStartInfo(setup, "/S") { UseShellExecute = false };
                using (var process = Process.Start(start))
                {
                    process.WaitForExit();
                    if (process.ExitCode != 0 || (string)registration.GetValue("DisplayVersion") != version ||
                        FileVersionInfo.GetVersionInfo(Path.Combine(folder, "TokenScope.exe")).FileVersion != version + ".0")
                        throw new IOException("安装程序未完成更新。");
                }
            }
            catch
            {
                CopyFiles(backup, folder);
                registration.SetValue("DisplayVersion", old);
                throw;
            }
            if (Path.GetDirectoryName(Path.GetFullPath(backup)) == AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\'))
                Directory.Delete(backup, true);
        }
        File.Delete(setup);
        File.Delete(setup + ".sha256");
        File.Delete(setup + ".sha256.sig");
    }

    [STAThread]
    private static void Main(string[] args)
    {
        int pid;
        if (args.Length != 2 || !int.TryParse(args[0], out pid)) return;
        string folder = null;
        try
        {
            bool first;
            using (var guard = new Mutex(true, UpdatePackage.UpdateMutex, out first))
            using (var registration = Registry.CurrentUser.OpenSubKey(Registration, true))
            {
                if (!first || registration == null) return;
                try
                {
                    using (var parent = Process.GetProcessById(pid))
                        if (!parent.WaitForExit(30000)) throw new IOException("请先关闭 TokenScope 后重试。");
                }
                catch (ArgumentException) { /* The dashboard already exited. */ }
                folder = (string)registration.GetValue("InstallLocation");
                Apply(folder, args[1], registration);
            }
        }
        catch (Exception error)
        {
            MessageBox.Show("更新未能完成，请稍后重试。\n" + error.Message, "TokenScope 更新",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
        if (String.IsNullOrEmpty(folder)) return;
        try
        {
            Process.Start(new ProcessStartInfo(Path.Combine(folder, "TokenScope.exe")) {
                UseShellExecute = false, WorkingDirectory = folder
            });
        }
        catch (Exception)
        {
            MessageBox.Show("请从开始菜单重新打开 TokenScope。", "TokenScope 更新");
        }
    }
}
