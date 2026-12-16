<#
.SYNOPSIS
  Copies the Valheim dedicated server to a new folder, moves the world selected in its start file there,
  installs the dashboard and the event log plugin, and puts a shortcut on the desktop.

.EXAMPLE
  .\installer\install.ps1
  .\installer\install.ps1 -Destination "E:\Valheim"
#>
param(
  # Dedicated server folder to copy, with start_headless_server.bat and BepInEx.
  [string]$SourceDir = 'C:\Program Files (x86)\Steam\steamapps\common\Valheim dedicated server',
  # New server folder. The shortcut starts the server from here.
  [string]$Destination = 'D:\Valheim Dedicated',
  # When set, no desktop shortcut is created.
  [switch]$NoShortcut,
  # For a test folder only. Moves the world even when a game server is running. Do not point this at a world
  # the server has open.
  [switch]$AssumeServerStopped
)

$ErrorActionPreference = 'Stop'

# Decisions about the launch line, the world files and the release hashes live in plan.mjs.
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
  Moves a world file, or a world directory. Windows PowerShell cannot move a directory onto another drive,
  so a directory goes through robocopy.
#>
function Move-WorldEntry([string]$From, [string]$To) {
  if (Test-Path -LiteralPath $To) {
    Write-Host "Already in the new server folder: $To"
    return
  }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $To) | Out-Null
    if ((Get-Item -LiteralPath $From).PSIsContainer) {
    $ErrorActionPreference = 'Continue'
    & robocopy $From $To /E /MOVE /NFL /NDL /NJH /NJS /R:1 /W:1 | Out-Null
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($code -ge 8) { throw "Could not move $From (robocopy exit $code)." }
    $left = Get-ChildItem -LiteralPath $From -Force -ErrorAction SilentlyContinue
    if ((Test-Path -LiteralPath $From) -and -not $left) { Remove-Item -LiteralPath $From -Force }
    return
  }
  Move-Item -LiteralPath $From -Destination $To
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js 26 or newer is required. Install it from https://nodejs.org and run this again.'
}
foreach ($required in @($Plan, $DashboardBuild, $PluginDll, (Join-Path $ScriptsDir 'start-valheim.ps1'))) {
  if (-not (Test-Path $required)) { throw "Missing $required. Use the ValheimDashboard-Setup.zip release, or build the dashboard and the plugin first." }
}
$startFile = Join-Path $SourceDir 'start_headless_server.bat'
if (-not (Test-Path $startFile)) { throw "No start_headless_server.bat in $SourceDir" }
$drive = Split-Path -Qualifier $Destination
if (-not (Test-Path "$drive\")) { throw "The drive for $Destination is not there. Pass -Destination." }

Write-Host "Copying the dedicated server from $SourceDir to $Destination."
$ErrorActionPreference = 'Continue'
& robocopy $SourceDir $Destination /E /NFL /NDL /NJH /NJS /XD worlds_local /R:1 /W:1 | Out-Null
$code = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($code -ge 8) { throw "Could not copy the server files (robocopy exit $code)." }

$destinationStart = Join-Path $Destination 'start_headless_server.bat'
$logFile = Join-Path $Destination 'logs.txt'
# The original start file still names the world and the folder it lives in. Only the copy is rewritten.
$sourceLaunch = Invoke-Plan @('launch', $startFile) | ConvertFrom-Json
$saveDir = $sourceLaunch.savedir
if (-not $sourceLaunch.world -or -not $saveDir) { throw "The start file in $SourceDir has no -world or -savedir." }
Invoke-Plan @('relocate', $destinationStart, $Destination, $logFile) | Out-Null

foreach ($name in @('adminlist.txt', 'bannedlist.txt', 'permittedlist.txt', 'owner.txt')) {
  $from = Join-Path $saveDir $name
  $to = Join-Path $Destination $name
  if ((Test-Path -LiteralPath $from) -and -not (Test-Path -LiteralPath $to)) {
    Copy-Item -LiteralPath $from -Destination $to
  }
}

if ((Get-Process -Name 'valheim_server' -ErrorAction SilentlyContinue) -and -not $AssumeServerStopped) {
  Write-Host "The game server is running, so the world stays where it is. Stop the server and run this installer again to move $($sourceLaunch.world)."
} else {
  $worldsLocal = Join-Path $saveDir 'worlds_local'
  if (Test-Path $worldsLocal) {
    $worldNames = @(Invoke-Plan @('worlds', $sourceLaunch.world, $worldsLocal))
    foreach ($name in $worldNames) {
      if (-not $name) { continue }
      Move-WorldEntry (Join-Path $worldsLocal $name) (Join-Path $Destination "worlds_local\$name")
      Write-Host "Moved world file $name"
    }
  }
  if (Test-Path $saveDir) {
    $sideNames = @(Invoke-Plan @('sides', $sourceLaunch.world, $saveDir))
    foreach ($name in $sideNames) {
      if (-not $name) { continue }
      Move-WorldEntry (Join-Path $saveDir $name) (Join-Path $Destination $name)
      Write-Host "Moved $name"
    }
  }
}

$pluginsDir = Join-Path $Destination 'BepInEx\plugins'
New-Item -ItemType Directory -Force -Path $pluginsDir | Out-Null
Copy-Item -LiteralPath $PluginDll -Destination (Join-Path $pluginsDir 'ValheimDashboard.EventLog.dll') -Force
Write-Host "Installed the event log plugin in $pluginsDir"

$dashboardDest = Join-Path $Destination 'dashboard'
if (Test-Path $dashboardDest) { Remove-Item $dashboardDest -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $dashboardDest 'build') | Out-Null
Copy-Item -Path (Join-Path $DashboardBuild '*') -Destination (Join-Path $dashboardDest 'build') -Recurse -Force
# A release zip may carry a portable node_modules next to the build. The repo's own node_modules is not one.
if ($FromRelease -and (Test-Path (Join-Path $PSScriptRoot 'dashboard\node_modules'))) {
  Copy-Item (Join-Path $PSScriptRoot 'dashboard\node_modules') (Join-Path $dashboardDest 'node_modules') -Recurse -Force
}

foreach ($name in @('run.ps1', 'run.cmd', 'plan.mjs', 'EXPOSE.txt')) {
  Copy-Item (Join-Path $PSScriptRoot $name) (Join-Path $Destination $name) -Force
}
$destScripts = Join-Path $Destination 'scripts'
New-Item -ItemType Directory -Force -Path $destScripts | Out-Null
Copy-Item (Join-Path $ScriptsDir 'start-valheim.ps1') (Join-Path $destScripts 'start-valheim.ps1') -Force
Copy-Item (Join-Path $ScriptsDir 'start-valheim.cmd') (Join-Path $destScripts 'start-valheim.cmd') -Force

$sums = Join-Path $PSScriptRoot 'SHA256SUMS.txt'
if (Test-Path $sums) {
  Copy-Item $sums (Join-Path $Destination 'SHA256SUMS.txt') -Force
  Invoke-Plan @('state', $sums, (Join-Path $Destination 'package-state.json')) | Out-Null
}

if (-not $NoShortcut) {
  $desktop = [Environment]::GetFolderPath('Desktop')
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut((Join-Path $desktop 'Valheim Dashboard.lnk'))
  $shortcut.TargetPath = Join-Path $Destination 'run.cmd'
  $shortcut.WorkingDirectory = $Destination
  $shortcut.Description = 'Start the Valheim server and the dashboard'
  $shortcut.Save()
  Write-Host "Shortcut: $(Join-Path $desktop 'Valheim Dashboard.lnk')"
}

Write-Host "Installed to $Destination. The dashboard listens on this PC only. See EXPOSE.txt there for ways to share it."
