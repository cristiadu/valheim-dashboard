using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Windows.Forms;

namespace ValheimDashboard.Setup
{
  internal sealed class SetupForm : Form
  {
    readonly TextBox zipBox = new TextBox();
    readonly TextBox nameBox = new TextBox();
    readonly Button installButton = new Button();
    readonly ProgressBar serverBar = new ProgressBar();
    readonly ProgressBar nodeBar = new ProgressBar();
    readonly ProgressBar pluginBar = new ProgressBar();
    readonly ProgressBar dashboardBar = new ProgressBar();
    readonly ProgressBar zrokBar = new ProgressBar();
    readonly CheckBox runBox = new CheckBox();
    readonly Button finishButton = new Button();
    readonly LinkLabel localLink = new LinkLabel();
    readonly LinkLabel shareLink = new LinkLabel();
    readonly StringBuilder errors = new StringBuilder();
    Process process;

    /// <summary>Builds the setup window: the server zip, the link name, and one bar for each install step.</summary>
    public SetupForm()
    {
      Text = "Valheim Dashboard Setup";
      FormBorderStyle = FormBorderStyle.FixedDialog;
      MaximizeBox = false;
      MinimizeBox = false;
      StartPosition = FormStartPosition.CenterScreen;
      ClientSize = new Size(520, 700);
      Font = new Font("Segoe UI", 9F);
      var iconPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "setup.ico");
      if (File.Exists(iconPath))
      {
        try { Icon = new Icon(iconPath); }
        catch (ArgumentException) { }
      }

      var header = new Panel { Dock = DockStyle.Top, Height = 72, BackColor = Color.FromArgb(27, 54, 42) };
      header.Controls.Add(new Label
      {
        Text = "Valheim Dashboard",
        Font = new Font("Segoe UI", 16F),
        ForeColor = Color.White,
        BackColor = header.BackColor,
        AutoSize = true,
        Location = new Point(20, 12)
      });
      header.Controls.Add(new Label
      {
        Text = "Install the dashboard for the dedicated server on this PC",
        ForeColor = Color.FromArgb(198, 214, 204),
        BackColor = header.BackColor,
        AutoSize = true,
        Location = new Point(22, 44)
      });

      var footer = new Panel { Dock = DockStyle.Bottom, Height = 56, BackColor = Color.FromArgb(245, 245, 245) };
      installButton.Text = "Install";
      installButton.Enabled = false;
      installButton.Size = new Size(96, 30);
      installButton.Location = new Point(308, 13);
      installButton.Click += InstallClick;
      finishButton.Text = "Finish";
      finishButton.Size = new Size(96, 30);
      finishButton.Location = new Point(404, 13);
      finishButton.Enabled = false;
      finishButton.Click += FinishClick;
      footer.Controls.Add(installButton);
      footer.Controls.Add(finishButton);

      var body = new Panel { Dock = DockStyle.Fill, BackColor = Color.White };
      body.Controls.Add(LabelAt("Valheim server folder (.zip)", 20, 12));
      zipBox.Location = new Point(20, 34);
      zipBox.Size = new Size(360, 23);
      zipBox.TextChanged += RefreshInstall;
      var browse = new Button { Text = "Browse...", Location = new Point(388, 32), Size = new Size(112, 27) };
      browse.Click += BrowseClick;
      body.Controls.Add(LabelAt("Public link name", 20, 68));
      nameBox.Text = "cotil-longhouse";
      nameBox.Location = new Point(20, 90);
      nameBox.Size = new Size(480, 23);
      nameBox.TextChanged += RefreshInstall;
      AddStep(body, "1. Check the dedicated server", "Finds the dedicated server, or opens Steam if it is not installed.", serverBar, 124);
      AddStep(body, "2. Install Node.js", "Node.js runs the dashboard. Setup uses this PC's copy, or downloads one.", nodeBar, 196);
      AddStep(body, "3. Install BepInEx and the plugin", "BepInEx lets the server load the event log plugin. Setup installs it if needed.", pluginBar, 268);
      AddStep(body, "4. Install the dashboard", "Unpacks the server zip into C:\\Valheim Server and installs the dashboard.", dashboardBar, 340);
      AddStep(body, "5. Set up zrok", "Turns on the public link, then deletes the token file. zrok keeps the account.", zrokBar, 412);
      runBox.Text = "Start the server and the dashboard";
      runBox.AutoSize = true;
      runBox.Checked = true;
      runBox.Enabled = false;
      runBox.Location = new Point(20, 484);
      localLink.Text = "http://127.0.0.1:3000";
      localLink.AutoSize = true;
      localLink.Location = new Point(20, 512);
      localLink.LinkClicked += (sender, args) => Process.Start(localLink.Text);
      shareLink.AutoSize = true;
      shareLink.Location = new Point(20, 534);
      shareLink.Visible = false;
      shareLink.LinkClicked += (sender, args) => Process.Start(shareLink.Text);
      body.Controls.AddRange(new Control[] { zipBox, browse, nameBox, runBox, localLink, shareLink });

      Controls.Add(body);
      Controls.Add(header);
      Controls.Add(footer);
      AcceptButton = installButton;
      FormClosing += OnFormClosing;

      var beside = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "server.zip");
      if (File.Exists(beside)) zipBox.Text = beside;
      RefreshInstall(null, EventArgs.Empty);
    }

    /// <summary>A label at [x], [y].</summary>
    static Label LabelAt(string text, int x, int y)
    {
      return new Label { Text = text, AutoSize = true, Location = new Point(x, y) };
    }

    /// <summary>One numbered step: its caption, a note of what the step does, and the bar under it.</summary>
    static void AddStep(Control parent, string caption, string note, ProgressBar bar, int y)
    {
      parent.Controls.Add(new Label { Text = caption, AutoSize = true, Location = new Point(20, y) });
      parent.Controls.Add(new Label
      {
        Text = note,
        AutoSize = true,
        MaximumSize = new Size(480, 0),
        ForeColor = Color.FromArgb(90, 90, 90),
        Location = new Point(20, y + 18)
      });
      bar.Location = new Point(20, y + 36);
      bar.Size = new Size(480, 18);
      bar.Maximum = 100;
      parent.Controls.Add(bar);
    }

    /// <summary>Lets them pick a different server zip than the one beside setup.</summary>
    void BrowseClick(object sender, EventArgs args)
    {
      using (var dialog = new OpenFileDialog())
      {
        dialog.Filter = "Zip files (*.zip)|*.zip";
        dialog.Title = "Valheim server folder";
        dialog.CheckFileExists = true;
        var currentDir = Path.GetDirectoryName(zipBox.Text);
        var downloads = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
        if (!string.IsNullOrEmpty(currentDir) && Directory.Exists(currentDir)) dialog.InitialDirectory = currentDir;
        else if (Directory.Exists(downloads)) dialog.InitialDirectory = downloads;
        if (dialog.ShowDialog(this) == DialogResult.OK) zipBox.Text = dialog.FileName;
      }
    }

    /// <summary>Install stays off until a real zip and a link name are filled in.</summary>
    void RefreshInstall(object sender, EventArgs args)
    {
      installButton.Enabled = zipBox.Text.Length > 0 && File.Exists(zipBox.Text) && nameBox.Text.Trim().Length > 0;
    }

    /// <summary>Runs install.ps1 and listens for its step and link lines.</summary>
    void InstallClick(object sender, EventArgs args)
    {
      if (!File.Exists(zipBox.Text) || nameBox.Text.Trim().Length == 0) return;
      if (nameBox.Text.IndexOf('"') >= 0)
      {
        MessageBox.Show(this, "Use a short link name: letters, digits and dashes.", Text);
        return;
      }
      installButton.Enabled = false;
      finishButton.Enabled = false;
      runBox.Enabled = false;
      serverBar.Value = 0;
      nodeBar.Value = 0;
      pluginBar.Value = 0;
      dashboardBar.Value = 0;
      zrokBar.Value = 0;
      errors.Clear();

      var folder = AppDomain.CurrentDomain.BaseDirectory;
      var script = Path.Combine(folder, "install.ps1");
      var start = new ProcessStartInfo
      {
        FileName = "powershell.exe",
        Arguments = "-NoProfile -ExecutionPolicy Bypass -File \"" + script + "\" -ServerZip \"" + zipBox.Text
          + "\" -LinkName \"" + nameBox.Text.Trim() + "\" -Setup",
        WorkingDirectory = folder,
        UseShellExecute = false,
        CreateNoWindow = true,
        RedirectStandardOutput = true,
        RedirectStandardError = true
      };
      process = new Process { StartInfo = start, EnableRaisingEvents = true };
      process.OutputDataReceived += OnOutput;
      process.ErrorDataReceived += OnError;
      process.Exited += OnExited;
      process.Start();
      process.BeginOutputReadLine();
      process.BeginErrorReadLine();
    }

    /// <summary>Reads a step or friends-link line from the installer.</summary>
    void OnOutput(object sender, DataReceivedEventArgs args)
    {
      if (args.Data == null) return;
      if (args.Data.StartsWith("link:", StringComparison.Ordinal))
      {
        var name = args.Data.Substring(5).Trim();
        BeginInvoke(new Action(() =>
        {
          shareLink.Text = "https://" + name + ".shares.zrok.io";
          shareLink.Visible = true;
        }));
        return;
      }
      if (!args.Data.StartsWith("step:", StringComparison.Ordinal)) return;
      var step = args.Data.Substring(5).Trim();
      BeginInvoke(new Action(() => ApplyStep(step)));
    }

    /// <summary>Fills the bar for [step] and marks the earlier steps finished.</summary>
    void ApplyStep(string step)
    {
      if (step == "server") serverBar.Value = 40;
      else if (step == "node") { serverBar.Value = 100; nodeBar.Value = 40; }
      else if (step == "plugin") { serverBar.Value = 100; nodeBar.Value = 100; pluginBar.Value = 40; }
      else if (step == "dashboard") { serverBar.Value = 100; nodeBar.Value = 100; pluginBar.Value = 100; dashboardBar.Value = 40; }
      else if (step == "zrok") { serverBar.Value = 100; nodeBar.Value = 100; pluginBar.Value = 100; dashboardBar.Value = 100; zrokBar.Value = 40; }
      else if (step == "done") { serverBar.Value = 100; nodeBar.Value = 100; pluginBar.Value = 100; dashboardBar.Value = 100; zrokBar.Value = 100; }
    }

    /// <summary>Keeps an error line to show if setup stops.</summary>
    void OnError(object sender, DataReceivedEventArgs args)
    {
      if (!string.IsNullOrWhiteSpace(args.Data)) errors.AppendLine(args.Data);
    }

    /// <summary>Enables Finish when setup succeeded, or shows the error and lets them try again.</summary>
    void OnExited(object sender, EventArgs args)
    {
      var code = process.ExitCode;
      var message = errors.ToString().Trim();
      BeginInvoke(new Action(() =>
      {
        if (code == 0)
        {
          ApplyStep("done");
          runBox.Enabled = true;
          finishButton.Enabled = true;
          AcceptButton = finishButton;
          return;
        }
        installButton.Enabled = true;
        MessageBox.Show(this, message.Length == 0 ? "Setup stopped." : message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
      }));
    }

    /// <summary>Closes setup, and starts Valheim Server when that box is still checked.</summary>
    void FinishClick(object sender, EventArgs args)
    {
      if (runBox.Checked)
      {
        var shortcut = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Desktop), "Valheim Server.lnk");
        if (File.Exists(shortcut))
        {
          Process.Start(new ProcessStartInfo { FileName = "explorer.exe", Arguments = "\"" + shortcut + "\"" });
        }
      }
      Close();
    }

    /// <summary>Stops the installer if the window is closed while it is still running.</summary>
    void OnFormClosing(object sender, FormClosingEventArgs args)
    {
      if (process != null && !process.HasExited)
      {
        try { process.Kill(); }
        catch (InvalidOperationException) { }
      }
    }
  }
}
