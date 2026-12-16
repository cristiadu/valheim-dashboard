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
  # Zip of that server folder, with worlds_local inside it. One zip sitting next to this script is used when this
  # is left empty. The world is not part of the GitHub package.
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

if (-not $ServerZip) {
  $beside = @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.zip' -File | Where-Object { $_.Name -ne 'ValheimDashboard-Setup.zip' })
  if ($beside.Count -eq 1) { $ServerZip = $beside[0].FullName }
}
if ($ServerZip) {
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
} else {
  Write-Host "No server folder zip was next to install.cmd. Put that zip there and run this again to fill $SaveDir."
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
