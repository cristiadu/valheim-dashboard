<#
.SYNOPSIS
  Installs the dashboard for the existing dedicated server, copies the event log plugin into that server's
  BepInEx plugins folder, and puts a shortcut on the desktop.

.EXAMPLE
  .\installer\install.ps1
#>
param(
  # Valheim dedicated server folder. The plugin is loaded only from its BepInEx\plugins folder.
  [string]$ServerDir = 'C:\Program Files (x86)\Steam\steamapps\common\Valheim dedicated server',
  # Folder for the dashboard program and the shortcut's script. This is not a second game server.
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Valheim Dashboard'),
  # Where the dedicated server keeps the world. The same path this server uses.
  [string]$SaveDir = 'C:\Valheim Server',
  # Zip of that server folder, with worlds_local inside it. When this is empty, the setup window asks for it.
  # The world is not part of the GitHub package.
  [string]$ServerZip,
  # When set, no desktop shortcut is created.
  [switch]$NoShortcut
)

$ErrorActionPreference = 'Stop'

$Plan = Join-Path $PSScriptRoot 'plan.mjs'

# A release zip keeps the payload next to this script. A checkout keeps it in the repo root.
$FromRelease = Test-Path (Join-Path $PSScriptRoot 'plugin\ValheimDashboard.EventLog.dll')
if ($FromRelease) {
  $DashboardBuild = Join-Path $PSScriptRoot 'dashboard\build'
  $PluginDll = Join-Path $PSScriptRoot 'plugin\ValheimDashboard.EventLog.dll'
  $ScriptsDir = Join-Path $PSScriptRoot 'scripts'
} else {
  $RepoRoot = Split-Path $PSScriptRoot -Parent
  $DashboardBuild = Join-Path $RepoRoot 'apps\dashboard\build'
  $PluginDll = Join-Path $RepoRoot 'plugins\event-log\bin\Release\netstandard2.1\ValheimDashboard.EventLog.dll'
  $ScriptsDir = Join-Path $RepoRoot 'scripts'
}

<#
.SYNOPSIS
  Runs plan.mjs with [Arguments] and returns its output lines.
#>
function Invoke-Plan([string[]]$Arguments) {
  $output = & node $Plan @Arguments
  if ($LASTEXITCODE -ne 0) { throw "node plan.mjs $($Arguments -join ' ') failed with exit code $LASTEXITCODE" }
  return $output
}

<#
.SYNOPSIS
  Tells whether this window is running with administrator rights. Copying the plugin into Program Files needs them.
#>
function Test-Administrator {
  $principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

<#
.SYNOPSIS
  Asks for the Valheim server folder zip. Returns the path, or $null when the window is closed.
#>
function Show-SetupForm {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  if (-not ('SetupWindow.Native' -as [type])) {
    Add-Type -Namespace SetupWindow -Name Native -MemberDefinition @'
      [System.Runtime.InteropServices.DllImport("kernel32.dll")]
      public static extern IntPtr GetConsoleWindow();
      [System.Runtime.InteropServices.DllImport("user32.dll")]
      public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
      [System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
      public static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, string lParam);
'@
  }
  [System.Windows.Forms.Application]::EnableVisualStyles()
  $script:chosenZip = $null

  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'Valheim Dashboard Setup'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false
  $form.StartPosition = 'CenterScreen'
  $form.ClientSize = New-Object System.Drawing.Size(520, 332)
  $form.Font = New-Object System.Drawing.Font('Segoe UI', 9)
  $form.BackColor = [System.Drawing.Color]::White

  $header = New-Object System.Windows.Forms.Panel
  $header.Dock = 'Top'
  $header.Height = 78
  $header.BackColor = [System.Drawing.Color]::FromArgb(27, 54, 42)
  $title = New-Object System.Windows.Forms.Label
  $title.Text = 'Valheim Dashboard'
  $title.Font = New-Object System.Drawing.Font('Segoe UI', 16)
  $title.ForeColor = [System.Drawing.Color]::White
  $title.BackColor = $header.BackColor
  $title.AutoSize = $true
  $title.Location = New-Object System.Drawing.Point(20, 14)
  $subtitle = New-Object System.Windows.Forms.Label
  $subtitle.Text = 'Install the dashboard for the dedicated server on this PC'
  $subtitle.ForeColor = [System.Drawing.Color]::FromArgb(198, 214, 204)
  $subtitle.BackColor = $header.BackColor
  $subtitle.AutoSize = $true
  $subtitle.Location = New-Object System.Drawing.Point(22, 46)
  $header.Controls.AddRange(@($title, $subtitle))

  $footer = New-Object System.Windows.Forms.Panel
  $footer.Dock = 'Bottom'
  $footer.Height = 56
  $footer.BackColor = [System.Drawing.Color]::FromArgb(245, 245, 245)
  $install = New-Object System.Windows.Forms.Button
  $install.Text = 'Install'
  $install.Enabled = $false
  $install.Location = New-Object System.Drawing.Point(308, 13)
  $install.Size = New-Object System.Drawing.Size(96, 30)
  $cancel = New-Object System.Windows.Forms.Button
  $cancel.Text = 'Cancel'
  $cancel.Location = New-Object System.Drawing.Point(412, 13)
  $cancel.Size = New-Object System.Drawing.Size(88, 30)
  $cancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
  $footer.Controls.AddRange(@($install, $cancel))

  $body = New-Object System.Windows.Forms.Panel
  $body.Dock = 'Fill'
  $body.BackColor = [System.Drawing.Color]::White
  $zipLabel = New-Object System.Windows.Forms.Label
  $zipLabel.Text = 'Valheim server folder (.zip)'
  $zipLabel.AutoSize = $true
  $zipLabel.Location = New-Object System.Drawing.Point(20, 16)
  $zipBox = New-Object System.Windows.Forms.TextBox
  $zipBox.Location = New-Object System.Drawing.Point(20, 40)
  $zipBox.Size = New-Object System.Drawing.Size(360, 23)
  $browse = New-Object System.Windows.Forms.Button
  $browse.Text = 'Browse...'
  $browse.Location = New-Object System.Drawing.Point(388, 38)
  $browse.Size = New-Object System.Drawing.Size(112, 27)
  $steps = New-Object System.Windows.Forms.Label
  $steps.Text = "This setup will:`r`n`r`n    Copy the event log plugin into the Steam dedicated server's BepInEx\plugins folder.`r`n    Unpack the zip above into C:\Valheim Server and select the world inside it.`r`n    Put a Valheim Dashboard shortcut on the desktop. It listens on this PC only."
  $steps.Location = New-Object System.Drawing.Point(20, 84)
  $steps.Size = New-Object System.Drawing.Size(480, 96)
  $body.Controls.AddRange(@($zipLabel, $zipBox, $browse, $steps))

  # Fill is added first so the header and footer keep their strips.
  $form.Controls.AddRange(@($body, $header, $footer))
  $form.AcceptButton = $install
  $form.CancelButton = $cancel
  $script:setupUi = @{ Form = $form; ZipBox = $zipBox; Install = $install }

  $browse.Add_Click({
    $dialog = New-Object System.Windows.Forms.OpenFileDialog
    $dialog.Filter = 'Zip files (*.zip)|*.zip'
    $dialog.Title = 'Valheim server folder'
    $dialog.CheckFileExists = $true
    $downloads = Join-Path $env:USERPROFILE 'Downloads'
    if (Test-Path $downloads) { $dialog.InitialDirectory = $downloads }
    if ($dialog.ShowDialog($script:setupUi.Form) -eq [System.Windows.Forms.DialogResult]::OK) {
      $script:setupUi.ZipBox.Text = $dialog.FileName
    }
  })
  $zipBox.Add_TextChanged({
    $script:setupUi.Install.Enabled = Test-Path -LiteralPath $script:setupUi.ZipBox.Text
  })
  $install.Add_Click({
    if (-not (Test-Path -LiteralPath $script:setupUi.ZipBox.Text)) { return }
    $script:chosenZip = $script:setupUi.ZipBox.Text
    $script:setupUi.Form.DialogResult = [System.Windows.Forms.DialogResult]::OK
  })
  $form.Add_Shown({
    $shown = $script:setupUi
    try {
      # Cue text so the file box does not look like a blank control. 0x1501 is EM_SETCUEBANNER.
      [void][SetupWindow.Native]::SendMessage($shown.ZipBox.Handle, 0x1501, [IntPtr]1, 'Choose a .zip file')
      $console = [SetupWindow.Native]::GetConsoleWindow()
      if ($console -ne [IntPtr]::Zero) { [void][SetupWindow.Native]::ShowWindow($console, 0) }
      $shown.Form.Activate()
    } catch {
      $shown.Form.Activate()
    }
  })

  $answer = $form.ShowDialog()
  if ($answer -ne [System.Windows.Forms.DialogResult]::OK) { return $null }
  return $script:chosenZip
}

<#
.SYNOPSIS
  Tells the person setup finished and gives them a link to the dashboard on this PC.
#>
function Show-InstalledForm([string]$Folder) {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  $script:dashboardInstallDir = $Folder
  $url = 'http://127.0.0.1:3000'

  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'Valheim Dashboard Setup'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false
  $form.StartPosition = 'CenterScreen'
  $form.ClientSize = New-Object System.Drawing.Size(440, 150)
  $form.Font = New-Object System.Drawing.Font('Segoe UI', 9)

  $done = New-Object System.Windows.Forms.Label
  $done.Text = "Installed. The Valheim Dashboard shortcut is on the desktop.`r`nOpen the dashboard on this PC:"
  $done.Location = New-Object System.Drawing.Point(20, 16)
  $done.Size = New-Object System.Drawing.Size(400, 40)

  $link = New-Object System.Windows.Forms.LinkLabel
  $link.Text = $url
  $link.AutoSize = $true
  $link.Location = New-Object System.Drawing.Point(20, 68)
  $link.Add_LinkClicked({
    $address = 'http://127.0.0.1:3000'
    $listening = $false
    try {
      $tcp = New-Object System.Net.Sockets.TcpClient
      $tcp.Connect('127.0.0.1', 3000)
      $listening = $true
      $tcp.Close()
    } catch {
      $listening = $false
    }
    if (-not $listening) {
      Start-Process -FilePath (Join-Path $script:dashboardInstallDir 'run.cmd') -WorkingDirectory $script:dashboardInstallDir
    }
    Start-Process $address
  })

  $close = New-Object System.Windows.Forms.Button
  $close.Text = 'Close'
  $close.DialogResult = [System.Windows.Forms.DialogResult]::OK
  $close.Location = New-Object System.Drawing.Point(324, 108)
  $close.Size = New-Object System.Drawing.Size(96, 28)
  $form.AcceptButton = $close
  $form.Controls.AddRange(@($done, $link, $close))
  [void]$form.ShowDialog()
}

# A double-click opens the setup window and asks for the zip. Passing -ServerZip skips the window.
if (-not $ServerZip) {
  if (-not (Test-Administrator)) {
    Start-Process -FilePath powershell.exe -Verb RunAs -ArgumentList @('-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath)
    exit 0
  }
  $ServerZip = Show-SetupForm
  if (-not $ServerZip) { exit 0 }
  $script:Interactive = $true
}

trap {
  if ($script:Interactive) {
    Add-Type -AssemblyName System.Windows.Forms
    [void][System.Windows.Forms.MessageBox]::Show("$_", 'Valheim Dashboard Setup', 'OK', 'Error')
    exit 1
  }
  Write-Host $_
  exit 1
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js 26 or newer is required. Install it from https://nodejs.org and run this again.'
}
foreach ($required in @($Plan, $DashboardBuild, $PluginDll, (Join-Path $ScriptsDir 'start-valheim.ps1'))) {
  if (-not (Test-Path $required)) { throw "Missing $required. Use the ValheimDashboard-Setup.zip release, or build the dashboard and the plugin first." }
}
$startFile = Join-Path $ServerDir 'start_headless_server.bat'
$pluginsDir = Join-Path $ServerDir 'BepInEx\plugins'
if (-not (Test-Path $startFile)) { throw "No start_headless_server.bat in $ServerDir" }
if (-not (Test-Path $pluginsDir)) { throw "No BepInEx\plugins folder in $ServerDir. The dedicated server cannot load the plugin without it." }

$pluginDest = Join-Path $pluginsDir 'ValheimDashboard.EventLog.dll'
Copy-Item -LiteralPath $PluginDll -Destination $pluginDest -Force
Write-Host "Installed the event log plugin at $pluginDest"

if (-not (Test-Path -LiteralPath $ServerZip)) { throw "No server folder zip at $ServerZip" }
$unpacked = Join-Path $env:TEMP ("valheim-server-folder-" + [guid]::NewGuid().ToString('n'))
  New-Item -ItemType Directory -Force -Path $unpacked | Out-Null
  try {
    & tar.exe -xf $ServerZip -C $unpacked
    if ($LASTEXITCODE -ne 0) { throw "tar could not unpack $ServerZip, exit code $LASTEXITCODE" }
    $worldRoot = $unpacked
    if (-not (Test-Path (Join-Path $worldRoot 'worlds_local'))) {
      $withWorlds = @(Get-ChildItem -LiteralPath $unpacked -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'worlds_local') })
      if ($withWorlds.Count -ne 1) { throw "The zip has no worlds_local folder, so the world cannot be found." }
      $worldRoot = $withWorlds[0].FullName
    }
    New-Item -ItemType Directory -Force -Path $SaveDir | Out-Null
    $ErrorActionPreference = 'Continue'
    & robocopy $worldRoot $SaveDir /E /NFL /NDL /NJH /NJS /R:1 /W:1 | Out-Null
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($code -ge 8) { throw "Could not copy the server folder into $SaveDir (robocopy exit $code)." }
    $world = "$(Invoke-Plan @('world', (Join-Path $SaveDir 'worlds_local')))".Trim()
    $logFile = Join-Path $SaveDir 'logs.txt'
    Invoke-Plan @('locate', $startFile, $SaveDir, $logFile, $world) | Out-Null
    Write-Host "Put the server folder in $SaveDir and selected world $world."
  } finally {
    Remove-Item $unpacked -Recurse -Force -ErrorAction SilentlyContinue
  }

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$dashboardDest = Join-Path $InstallDir 'dashboard'
if (Test-Path $dashboardDest) { Remove-Item $dashboardDest -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $dashboardDest 'build') | Out-Null
Copy-Item -Path (Join-Path $DashboardBuild '*') -Destination (Join-Path $dashboardDest 'build') -Recurse -Force
if ($FromRelease -and (Test-Path (Join-Path $PSScriptRoot 'dashboard\node_modules'))) {
  Copy-Item (Join-Path $PSScriptRoot 'dashboard\node_modules') (Join-Path $dashboardDest 'node_modules') -Recurse -Force
}

foreach ($name in @('run.ps1', 'run.cmd', 'plan.mjs', 'EXPOSE.txt')) {
  Copy-Item (Join-Path $PSScriptRoot $name) (Join-Path $InstallDir $name) -Force
}
$destScripts = Join-Path $InstallDir 'scripts'
New-Item -ItemType Directory -Force -Path $destScripts | Out-Null
Copy-Item (Join-Path $ScriptsDir 'start-valheim.ps1') (Join-Path $destScripts 'start-valheim.ps1') -Force
Copy-Item (Join-Path $ScriptsDir 'start-valheim.cmd') (Join-Path $destScripts 'start-valheim.cmd') -Force
[IO.File]::WriteAllText((Join-Path $InstallDir 'server-dir.txt'), $ServerDir, [Text.UTF8Encoding]::new($false))

$sums = Join-Path $PSScriptRoot 'SHA256SUMS.txt'
if (Test-Path $sums) {
  Copy-Item $sums (Join-Path $InstallDir 'SHA256SUMS.txt') -Force
  Invoke-Plan @('state', $sums, (Join-Path $InstallDir 'package-state.json')) | Out-Null
}

if (-not $NoShortcut) {
  $desktop = [Environment]::GetFolderPath('Desktop')
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut((Join-Path $desktop 'Valheim Dashboard.lnk'))
  $shortcut.TargetPath = Join-Path $InstallDir 'run.cmd'
  $shortcut.WorkingDirectory = $InstallDir
  $shortcut.Description = 'Start the Valheim server and the dashboard'
  $shortcut.Save()
  Write-Host "Shortcut: $(Join-Path $desktop 'Valheim Dashboard.lnk')"
}

Write-Host "Dashboard installed in $InstallDir. It listens on this PC only. See EXPOSE.txt there for ways to share it."
if ($script:Interactive) {
  Show-InstalledForm $InstallDir
}
