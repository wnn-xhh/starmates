using System;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

internal static class UpdatePackage
{
    internal const string Helper = "TokenScope.Update.exe";
    internal const string UpdateMutex = @"Local\TokenScope.Update.492F2216";

    internal static string FileName(string version)
    {
        if (!Regex.IsMatch(version, @"\A(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\z"))
            throw new InvalidDataException("版本号无效。");
        return "TokenScope-Setup-" + version + "-windows-x64.exe";
    }

    internal static string Resource(string name)
    {
        using (var reader = new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream(name)))
            return reader.ReadToEnd();
    }

    // The signature covers the complete checksum line, including version and architecture.
    internal static void Verify(Stream installer, string version, byte[] checksum, byte[] signature)
    {
        using (var key = new RSACryptoServiceProvider(new CspParameters(24)))
        {
            key.PersistKeyInCsp = false;
            key.FromXmlString(Resource("update-key.xml"));
            if (!key.VerifyData(checksum, CryptoConfig.MapNameToOID("SHA256"), signature))
                throw new InvalidDataException("发行签名无效。");
        }
        using (var sha = SHA256.Create())
        {
            var hash = BitConverter.ToString(sha.ComputeHash(installer)).Replace("-", "").ToLowerInvariant();
            if (Encoding.ASCII.GetString(checksum).TrimEnd('\r', '\n') != hash + "  " + FileName(version))
                throw new InvalidDataException("安装包校验失败。");
        }
    }
}
