// Multi Mail Notifier one-click updater (Native Messaging host)
// Compiled on the user's PC by install.bat with the built-in .NET Framework
// csc.exe, so the extension package stays small (no 6MB Go binary).
// Protocol: 4-byte little-endian length + JSON, one request, one reply.
//   {"action":"ping"}                          -> {"ok":true,"extDir":...,"version":...}
//   {"action":"update","url":...,"version":...} -> download zip, verify, backup, overwrite
using System;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

class Updater
{
    static string JsonGet(string json, string key)
    {
        Match m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
        if (!m.Success) return "";
        string v = m.Groups[1].Value;
        v = v.Replace("\\/", "/").Replace("\\\"", "\"").Replace("\\\\", "\\");
        return v;
    }

    static string JsonEscape(string s)
    {
        return s.Replace("\\", "\\\\").Replace("\"", "\\\"");
    }

    static void Reply(string json)
    {
        byte[] data = Encoding.UTF8.GetBytes(json);
        Stream stdout = Console.OpenStandardOutput();
        stdout.Write(BitConverter.GetBytes(data.Length), 0, 4);
        stdout.Write(data, 0, data.Length);
        stdout.Flush();
    }

    static void Fail(string msg)
    {
        Reply("{\"ok\":false,\"error\":\"" + JsonEscape(msg) + "\"}");
    }

    static string ReadConfigExtDir()
    {
        string exeDir = AppDomain.CurrentDomain.BaseDirectory;
        string cfgPath = Path.Combine(exeDir, "config.json");
        if (!File.Exists(cfgPath)) return "";
        string text = File.ReadAllText(cfgPath, Encoding.UTF8); // tolerates BOM
        return JsonGet(text, "extDir");
    }

    static string ReadManifestVersion(string extDir)
    {
        string p = Path.Combine(extDir, "manifest.json");
        if (!File.Exists(p)) return "";
        return JsonGet(File.ReadAllText(p, Encoding.UTF8), "version");
    }

    static bool UrlAllowed(string url)
    {
        if (!url.StartsWith("https://") || !url.EndsWith(".zip")) return false;
        if (url.StartsWith("https://github.com/djkyc/browser-plug-in/releases/download/")) return true;
        if (url.StartsWith("https://gh-proxy.com/https://github.com/djkyc/browser-plug-in/releases/download/")) return true;
        if (url.StartsWith("https://ghfast.top/https://github.com/djkyc/browser-plug-in/releases/download/")) return true;
        return false;
    }

    static void CopyDir(string src, string dst)
    {
        Directory.CreateDirectory(dst);
        foreach (string f in Directory.GetFiles(src))
            File.Copy(f, Path.Combine(dst, Path.GetFileName(f)), true);
        foreach (string d in Directory.GetDirectories(src))
            CopyDir(d, Path.Combine(dst, Path.GetFileName(d)));
    }

    static int Main()
    {
        try
        {
            Stream stdin = Console.OpenStandardInput();
            byte[] lenBuf = new byte[4];
            int read = 0;
            while (read < 4)
            {
                int n = stdin.Read(lenBuf, read, 4 - read);
                if (n <= 0) return 0;
                read += n;
            }
            int len = BitConverter.ToInt32(lenBuf, 0);
            if (len <= 0 || len > 1024 * 1024) { Fail("bad request"); return 0; }
            byte[] buf = new byte[len];
            read = 0;
            while (read < len)
            {
                int n = stdin.Read(buf, read, len - read);
                if (n <= 0) break;
                read += n;
            }
            string req = Encoding.UTF8.GetString(buf, 0, read);
            string action = JsonGet(req, "action");

            string extDir = ReadConfigExtDir();
            if (extDir == "" || !File.Exists(Path.Combine(extDir, "manifest.json")))
            {
                Fail("updater config missing: run install.bat in the updater folder again");
                return 0;
            }

            if (action == "ping")
            {
                Reply("{\"ok\":true,\"extDir\":\"" + JsonEscape(extDir) +
                      "\",\"version\":\"" + JsonEscape(ReadManifestVersion(extDir)) + "\"}");
                return 0;
            }
            if (action != "update") { Fail("unknown action " + action); return 0; }

            string url = JsonGet(req, "url");
            string version = JsonGet(req, "version");
            if (!UrlAllowed(url)) { Fail("download url not allowed"); return 0; }

            string tmpZip = Path.Combine(Path.GetTempPath(), "mmn-update-" + Guid.NewGuid().ToString("N") + ".zip");
            string tmpDir = Path.Combine(Path.GetTempPath(), "mmn-update-" + Guid.NewGuid().ToString("N"));
            try
            {
                ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
                using (WebClient wc = new WebClient())
                {
                    wc.Headers.Add("User-Agent", "mmn-updater");
                    wc.DownloadFile(url, tmpZip);
                }
                ZipFile.ExtractToDirectory(tmpZip, tmpDir);
                // zip top level is multi-mail-notifier/ ; fall back to root
                string srcDir = Path.Combine(tmpDir, "multi-mail-notifier");
                if (!File.Exists(Path.Combine(srcDir, "manifest.json"))) srcDir = tmpDir;
                string newVersion = ReadManifestVersion(srcDir);
                if (newVersion == "" || (version != "" && newVersion != version))
                {
                    Fail("zip version mismatch: " + newVersion + " vs " + version);
                    return 0;
                }
                // backup current extension folder (keep one copy)
                string bakDir = extDir.TrimEnd('\\', '/') + ".bak";
                if (Directory.Exists(bakDir)) Directory.Delete(bakDir, true);
                CopyDir(extDir, bakDir);
                try
                {
                    CopyDir(srcDir, extDir);
                }
                catch (Exception ex)
                {
                    CopyDir(bakDir, extDir); // rollback
                    Fail("overwrite failed, rolled back: " + ex.Message);
                    return 0;
                }
                if (ReadManifestVersion(extDir) != newVersion)
                {
                    CopyDir(bakDir, extDir);
                    Fail("version check after overwrite failed, rolled back");
                    return 0;
                }
                Reply("{\"ok\":true,\"extDir\":\"" + JsonEscape(extDir) +
                      "\",\"version\":\"" + JsonEscape(newVersion) + "\"}");
                return 0;
            }
            finally
            {
                try { if (File.Exists(tmpZip)) File.Delete(tmpZip); } catch { }
                try { if (Directory.Exists(tmpDir)) Directory.Delete(tmpDir, true); } catch { }
            }
        }
        catch (Exception ex)
        {
            Fail(ex.Message);
            return 0;
        }
    }
}
