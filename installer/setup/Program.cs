using System;
using System.Windows.Forms;

namespace ValheimDashboard.Setup
{
  internal static class Program
  {
    /// <summary>Opens the setup window. Windows asks for administrator permission because of the manifest.</summary>
    [STAThread]
    private static void Main()
    {
      Application.EnableVisualStyles();
      Application.SetCompatibleTextRenderingDefault(false);
      Application.Run(new SetupForm());
    }
  }
}
