<#
.SYNOPSIS
  Zips this PC's Valheim server folder, start_headless_server.bat, your zrok token, and the published setup program into one file to hand to someone.

.EXAMPLE
  Double-click bundle.cmd, or Package Valheim Server on the desktop. Paste the account token from myzrok.io, then click Create zip.
#>
param(
  [string]$ServerDir = 'C:\Valheim Server',
  # A local setup zip. When omitted, the latest public GitHub release is downloaded.
  [string]$InstallerZip,
  [string]$TokenFile,
  [string]$ZrokToken,
  [string]$OutFile
)

$ErrorActionPreference = 'Stop'

<#
.SYNOPSIS
  Hides the console so the package window is the only thing on screen.
#>
function Hide-BundleConsole {
  if (-not ('BundleWindow.Native' -as [type])) {
    Add-Type -Namespace BundleWindow -Name Native -MemberDefinition @'
      [System.Runtime.InteropServices.DllImport("kernel32.dll")]
      public static extern IntPtr GetConsoleWindow();
      [System.Runtime.InteropServices.DllImport("user32.dll")]
      public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
'@
  }
  $console = [BundleWindow.Native]::GetConsoleWindow()
  if ($console -ne [IntPtr]::Zero) { [void][BundleWindow.Native]::ShowWindow($console, 0) }
}

<#
.SYNOPSIS
  Desktop folder Explorer is showing, including when setup is running as administrator.
#>
function Get-DesktopFolder {
  $raw = (Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders' -ErrorAction SilentlyContinue).Desktop
  if ($raw) {
    $expanded = [Environment]::ExpandEnvironmentVariables([string]$raw)
    if ($expanded -and (Test-Path -LiteralPath $expanded)) { return $expanded }
  }
  $folder = [Environment]::GetFolderPath('Desktop')
  if (-not $folder) { throw 'Windows did not report a desktop folder.' }
  return $folder
}

<#
.SYNOPSIS
  Downloads ValheimDashboard-Setup.zip from the latest public release.
#>
function Get-PublishedSetupZip {
  $dest = Join-Path $env:TEMP 'ValheimDashboard-Setup.zip'
  $url = 'https://github.com/cristiadu/valheim-dashboard/releases/latest/download/ValheimDashboard-Setup.zip'
  Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
  if (-not (Test-Path -LiteralPath $dest)) { throw 'Could not download the setup program from the latest release.' }
  return $dest
}

<#
.SYNOPSIS
  Uses the given setup zip, or downloads the latest public release when none was given.
#>
function Resolve-SetupZip([string]$Path) {
  if ($Path) {
    if (-not (Test-Path -LiteralPath $Path)) { throw "Missing $Path" }
    return $Path
  }
  return Get-PublishedSetupZip
}

<#
.SYNOPSIS
  Path of the dedicated server's start_headless_server.bat, which holds the server password.
#>
function Find-StartFile {
  $dirs = @()
  $saved = Join-Path $env:LOCALAPPDATA 'Valheim Dashboard\server-dir.txt'
  if (Test-Path -LiteralPath $saved) { $dirs += [IO.File]::ReadAllText($saved).Trim() }
  $dirs += 'C:\Program Files (x86)\Steam\steamapps\common\Valheim dedicated server'
  foreach ($key in @(
    'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam',
    'HKLM:\SOFTWARE\Valve\Steam',
    'HKCU:\Software\Valve\Steam'
  )) {
    $props = Get-ItemProperty -Path $key -ErrorAction SilentlyContinue
    $steam = if ($props.InstallPath) { $props.InstallPath } elseif ($props.SteamPath) { $props.SteamPath } else { $null }
    if (-not $steam) { continue }
    $dirs += Join-Path $steam 'steamapps\common\Valheim dedicated server'
    $vdf = Join-Path $steam 'steamapps\libraryfolders.vdf'
    if (Test-Path -LiteralPath $vdf) {
      foreach ($match in [regex]::Matches([IO.File]::ReadAllText($vdf), '"path"\s+"([^"]+)"')) {
        $library = $match.Groups[1].Value -replace '\\\\', '\'
        $dirs += Join-Path $library 'steamapps\common\Valheim dedicated server'
      }
    }
  }
  foreach ($dir in $dirs) {
    if (-not $dir) { continue }
    $start = Join-Path $dir 'start_headless_server.bat'
    if (Test-Path -LiteralPath $start) { return $start }
  }
  return $null
}

<#
.SYNOPSIS
  Puts Package Valheim Server on the desktop, pointed at this script.
#>
function Install-PackageShortcut {
  $desktop = Get-DesktopFolder
  $shell = New-Object -ComObject WScript.Shell
  $link = Join-Path $desktop 'Package Valheim Server.lnk'
  $shortcut = $shell.CreateShortcut($link)
  $shortcut.TargetPath = Join-Path $PSScriptRoot 'bundle.cmd'
  $shortcut.WorkingDirectory = $PSScriptRoot
  $shortcut.Description = 'Zip this server, the zrok token, and the published setup'
  $icon = Join-Path $PSScriptRoot 'setup\package.ico'
  if (Test-Path -LiteralPath $icon) { $shortcut.IconLocation = "$icon,0" }
  $shortcut.Save()
}

<#
.SYNOPSIS
  Builds the zip someone else unzips: setup, readme, the start file with the server password, and this PC's server folder with the zrok token.
#>
function New-HandoffZip([string]$ServerDir, [string]$InstallerZip, [string]$ZrokToken, [string]$OutFile) {
  if (-not $ZrokToken) { throw 'Paste the account token from myzrok.io.' }
  $InstallerZip = Resolve-SetupZip $InstallerZip
  if (-not (Test-Path -LiteralPath $ServerDir)) { throw "Missing $ServerDir" }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $stage = Join-Path $env:TEMP ("valheim-bundle-" + [guid]::NewGuid().ToString('n'))
  $serverCopy = Join-Path $stage 'server'
  New-Item -ItemType Directory -Force -Path $serverCopy | Out-Null
  try {
    [IO.Compression.ZipFile]::ExtractToDirectory($InstallerZip, $stage)
    Copy-Item (Join-Path $PSScriptRoot 'readme.txt') (Join-Path $stage 'readme.txt') -Force
    $readmeHtml = Join-Path $PSScriptRoot 'readme.html'
    if (Test-Path -LiteralPath $readmeHtml) {
      Copy-Item $readmeHtml (Join-Path $stage 'readme.html') -Force
    }
    $readmePictures = Join-Path $PSScriptRoot 'readme'
    if (Test-Path -LiteralPath $readmePictures) {
      $stagePictures = Join-Path $stage 'readme'
      New-Item -ItemType Directory -Force -Path $stagePictures | Out-Null
      Copy-Item (Join-Path $readmePictures '*') $stagePictures -Force
    }
    & robocopy $ServerDir $serverCopy /E /NFL /NDL /NJH /NJS /R:1 /W:1 | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Could not copy $ServerDir (robocopy $LASTEXITCODE)." }
    $global:LASTEXITCODE = 0
    $startFile = Find-StartFile
    if (-not $startFile) { throw 'No start_headless_server.bat on the dedicated server. That file has the server password.' }
    Copy-Item -LiteralPath $startFile -Destination (Join-Path $serverCopy 'start_headless_server.bat') -Force
    [IO.File]::WriteAllText((Join-Path $serverCopy 'zrok-token.txt'), $ZrokToken.Trim(), [Text.UTF8Encoding]::new($false))
    [IO.Compression.ZipFile]::CreateFromDirectory($serverCopy, (Join-Path $stage 'server.zip'))
    Remove-Item $serverCopy -Recurse -Force
    $outParent = Split-Path -Parent $OutFile
    if ($outParent) { New-Item -ItemType Directory -Force -Path $outParent | Out-Null }
    if (Test-Path -LiteralPath $OutFile) { Remove-Item -LiteralPath $OutFile -Force }
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $OutFile)
    Write-Host "Wrote $OutFile"
  } finally {
    Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
  }
}

<#
.SYNOPSIS
  Asks for the server folder and the zrok token, then writes the handoff zip.
#>
function Show-BundleForm([string]$ServerDir, [string]$InstallerZip, [string]$OutFile) {
  $script:bundleInstallerZip = $InstallerZip
  $script:bundleOutFile = $OutFile
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  [System.Windows.Forms.Application]::EnableVisualStyles()
  try { Hide-BundleConsole } catch { }

  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'Package Valheim Dashboard'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false
  $form.StartPosition = 'CenterScreen'
  $form.ClientSize = New-Object System.Drawing.Size(520, 300)
  $form.Font = New-Object System.Drawing.Font('Segoe UI', 9)
  $form.BackColor = [System.Drawing.Color]::White
  $iconPath = Join-Path $PSScriptRoot 'setup\package.ico'
  if (Test-Path -LiteralPath $iconPath) {
    try { $form.Icon = New-Object System.Drawing.Icon $iconPath } catch { }
  }

  $header = New-Object System.Windows.Forms.Panel
  $header.Dock = 'Top'
  $header.Height = 72
  $header.BackColor = [System.Drawing.Color]::FromArgb(27, 54, 42)
  $title = New-Object System.Windows.Forms.Label
  $title.Text = 'Package Valheim Dashboard'
  $title.Font = New-Object System.Drawing.Font('Segoe UI', 16)
  $title.ForeColor = [System.Drawing.Color]::White
  $title.BackColor = $header.BackColor
  $title.AutoSize = $true
  $title.Location = New-Object System.Drawing.Point(20, 12)
  $subtitle = New-Object System.Windows.Forms.Label
  $subtitle.Text = 'Zip this PC''s server and the setup program for someone else'
  $subtitle.ForeColor = [System.Drawing.Color]::FromArgb(198, 214, 204)
  $subtitle.BackColor = $header.BackColor
  $subtitle.AutoSize = $true
  $subtitle.Location = New-Object System.Drawing.Point(22, 44)
  $header.Controls.AddRange(@($title, $subtitle))

  $footer = New-Object System.Windows.Forms.Panel
  $footer.Dock = 'Bottom'
  $footer.Height = 56
  $footer.BackColor = [System.Drawing.Color]::FromArgb(245, 245, 245)
  $create = New-Object System.Windows.Forms.Button
  $create.Text = 'Create zip'
  $create.Enabled = $false
  $create.Location = New-Object System.Drawing.Point(300, 13)
  $create.Size = New-Object System.Drawing.Size(104, 30)
  $cancel = New-Object System.Windows.Forms.Button
  $cancel.Text = 'Cancel'
  $cancel.Location = New-Object System.Drawing.Point(412, 13)
  $cancel.Size = New-Object System.Drawing.Size(88, 30)
  $cancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
  $footer.Controls.AddRange(@($create, $cancel))

  $body = New-Object System.Windows.Forms.Panel
  $body.Dock = 'Fill'
  $serverLabel = New-Object System.Windows.Forms.Label
  $serverLabel.Text = 'Server folder'
  $serverLabel.AutoSize = $true
  $serverLabel.Location = New-Object System.Drawing.Point(20, 16)
  $serverBox = New-Object System.Windows.Forms.TextBox
  $serverBox.Text = $ServerDir
  $serverBox.Location = New-Object System.Drawing.Point(20, 38)
  $serverBox.Size = New-Object System.Drawing.Size(360, 23)
  $browse = New-Object System.Windows.Forms.Button
  $browse.Text = 'Browse...'
  $browse.Location = New-Object System.Drawing.Point(388, 36)
  $browse.Size = New-Object System.Drawing.Size(112, 27)
  $tokenLabel = New-Object System.Windows.Forms.Label
  $tokenLabel.Text = 'zrok account token'
  $tokenLabel.AutoSize = $true
  $tokenLabel.Location = New-Object System.Drawing.Point(20, 74)
  $tokenBox = New-Object System.Windows.Forms.TextBox
  $tokenBox.UseSystemPasswordChar = $true
  $tokenBox.Location = New-Object System.Drawing.Point(20, 96)
  $tokenBox.Size = New-Object System.Drawing.Size(360, 23)
  $openSite = New-Object System.Windows.Forms.LinkLabel
  $openSite.Text = 'Open myzrok.io'
  $openSite.AutoSize = $true
  $openSite.Location = New-Object System.Drawing.Point(388, 100)
  $hint = New-Object System.Windows.Forms.Label
  $hint.Text = "Paste one line from myzrok.io. Create zip downloads the latest public setup and saves ValheimDashboard.zip on your desktop."
  $hint.Location = New-Object System.Drawing.Point(20, 128)
  $hint.Size = New-Object System.Drawing.Size(480, 36)
  $body.Controls.AddRange(@($serverLabel, $serverBox, $browse, $tokenLabel, $tokenBox, $openSite, $hint))

  $form.Controls.AddRange(@($body, $header, $footer))
  $form.AcceptButton = $create
  $form.CancelButton = $cancel
  $script:bundleUi = @{ Form = $form; ServerBox = $serverBox; TokenBox = $tokenBox; Create = $create }

  $browse.Add_Click({
    $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
    $dialog.Description = 'Valheim server folder'
    $current = $script:bundleUi.ServerBox.Text
    if ($current -and (Test-Path -LiteralPath $current)) { $dialog.SelectedPath = $current }
    if ($dialog.ShowDialog($script:bundleUi.Form) -eq [System.Windows.Forms.DialogResult]::OK) {
      $script:bundleUi.ServerBox.Text = $dialog.SelectedPath
    }
  })
  $openSite.Add_LinkClicked({ Start-Process 'https://myzrok.io' })
  $refresh = {
    $ui = $script:bundleUi
    $hasServer = $ui.ServerBox.Text -and (Test-Path -LiteralPath $ui.ServerBox.Text)
    $ui.Create.Enabled = [bool]($hasServer -and $ui.TokenBox.Text.Trim())
  }
  $serverBox.Add_TextChanged($refresh)
  $tokenBox.Add_TextChanged($refresh)
  & $refresh
  $create.Add_Click({
    $ui = $script:bundleUi
    if (-not $ui.TokenBox.Text.Trim()) { return }
    if (-not $ui.ServerBox.Text -or -not (Test-Path -LiteralPath $ui.ServerBox.Text)) { return }
    $ui.Create.Enabled = $false
    $ui.Form.UseWaitCursor = $true
    $ui.Form.Refresh()
    try {
      New-HandoffZip $ui.ServerBox.Text $script:bundleInstallerZip $ui.TokenBox.Text.Trim() $script:bundleOutFile
      [void][System.Windows.Forms.MessageBox]::Show("Saved $OutFile", 'Package Valheim Dashboard')
      $ui.Form.DialogResult = [System.Windows.Forms.DialogResult]::OK
    } catch {
      $ui.Form.UseWaitCursor = $false
      $ui.Create.Enabled = $true
      [void][System.Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Package Valheim Dashboard')
    }
  })

  $answer = $form.ShowDialog()
  if ($answer -ne [System.Windows.Forms.DialogResult]::OK) { return $false }
  return $true
}

if (-not $OutFile) { $OutFile = Join-Path (Get-DesktopFolder) 'ValheimDashboard.zip' }
Install-PackageShortcut

if (-not $ZrokToken -and -not $TokenFile) {
  $besideServer = Join-Path $ServerDir 'zrok-token.txt'
  if (Test-Path -LiteralPath $besideServer) { $TokenFile = $besideServer }
  elseif ($env:ZROK_TOKEN) { $ZrokToken = $env:ZROK_TOKEN }
}

if ($PSBoundParameters.ContainsKey('TokenFile') -or $PSBoundParameters.ContainsKey('ZrokToken') -or $TokenFile -or $ZrokToken) {
  if (-not $ZrokToken) {
    $ZrokToken = [IO.File]::ReadAllText($TokenFile).Trim().TrimStart([char]0xFEFF)
  }
  New-HandoffZip $ServerDir $InstallerZip $ZrokToken $OutFile
  return
}

[void](Show-BundleForm $ServerDir $InstallerZip $OutFile)
