using System;
using System.Diagnostics;
using System.IO;

namespace ValheimDashboard.Setup
{
  internal static class Program
  {
    // Windows asks for administrator permission because of app.manifest, then this starts setup.
    [STAThread]
    private static int Main()
    {
      var folder = AppDomain.CurrentDomain.BaseDirectory;
      var script = Path.Combine(folder, "install.ps1");
      var start = new ProcessStartInfo
      {
        FileName = "powershell.exe",
        Arguments = "-NoProfile -STA -ExecutionPolicy Bypass -File \"" + script + "\"",
        WorkingDirectory = folder,
        UseShellExecute = false
      };
      using (var process = Process.Start(start))
      {
        if (process == null) return 1;
        process.WaitForExit();
        return process.ExitCode;
      }
    }
  }
}
