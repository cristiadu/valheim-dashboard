<#
.SYNOPSIS
  Zips this PC's Valheim server folder, start_headless_server.bat, and the dashboard logs so someone else can run it, or send the logs back.
#>
param(
  [string]$ServerDir = 'C:\Valheim Server',
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Valheim Dashboard'),
  [string]$OutFile = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'ValheimServer.zip')
)

$ErrorActionPreference = 'Stop'

<#
.SYNOPSIS
  Hides the console so only the saved-file message is shown.
#>
function Hide-ExportConsole {
  if (-not ('ExportWindow.Native' -as [type])) {
    Add-Type -Namespace ExportWindow -Name Native -MemberDefinition @'
      [System.Runtime.InteropServices.DllImport("kernel32.dll")]
      public static extern IntPtr GetConsoleWindow();
      [System.Runtime.InteropServices.DllImport("user32.dll")]
      public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
'@
  }
  $console = [ExportWindow.Native]::GetConsoleWindow()
  if ($console -ne [IntPtr]::Zero) { [void][ExportWindow.Native]::ShowWindow($console, 0) }
}

<#
.SYNOPSIS
  Path of the dedicated server's start_headless_server.bat, which holds the server password.
#>
function Find-StartFile {
  $dirs = @()
  $saved = Join-Path $InstallDir 'server-dir.txt'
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

try { Hide-ExportConsole } catch { }

if (-not (Test-Path -LiteralPath $ServerDir)) { throw "Missing $ServerDir" }

Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Windows.Forms
$stage = Join-Path $env:TEMP ("valheim-export-" + [guid]::NewGuid().ToString('n'))
$serverCopy = Join-Path $stage 'server'
New-Item -ItemType Directory -Force -Path $serverCopy | Out-Null
try {
  & robocopy $ServerDir $serverCopy /E /XF zrok-token.txt /NFL /NDL /NJH /NJS /R:1 /W:1 | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Could not copy $ServerDir (robocopy $LASTEXITCODE)." }
  $global:LASTEXITCODE = 0
  $startFile = Find-StartFile
  if (-not $startFile) { throw 'No start_headless_server.bat on the dedicated server. That file has the server password.' }
  Copy-Item -LiteralPath $startFile -Destination (Join-Path $serverCopy 'start_headless_server.bat') -Force
  $logs = Join-Path $serverCopy 'dashboard-logs'
  New-Item -ItemType Directory -Force -Path $logs | Out-Null
  foreach ($name in @('dashboard.log', 'updater.log', 'zrok.log')) {
    $source = Join-Path $InstallDir $name
    if (Test-Path -LiteralPath $source) { Copy-Item -LiteralPath $source -Destination (Join-Path $logs $name) -Force }
  }
  $outParent = Split-Path -Parent $OutFile
  if ($outParent) { New-Item -ItemType Directory -Force -Path $outParent | Out-Null }
  if (Test-Path -LiteralPath $OutFile) { Remove-Item -LiteralPath $OutFile -Force }
  [IO.Compression.ZipFile]::CreateFromDirectory($serverCopy, $OutFile)
  [void][System.Windows.Forms.MessageBox]::Show("Saved $OutFile", 'Export Valheim Server')
} finally {
  Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
}
