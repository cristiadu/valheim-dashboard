<#
.SYNOPSIS
  Installs the dashboard, the event log plugin, and the zrok share for this PC's dedicated server.
  The setup window is Valheim Dashboard Setup.exe. This script does the install.
#>
param(
  [string]$ServerDir = 'C:\Program Files (x86)\Steam\steamapps\common\Valheim dedicated server',
  # Dashboard program folder. Not a second game server.
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Valheim Dashboard'),
  [string]$SaveDir = 'C:\Valheim Server',
  # The world zip is not in the GitHub download. The setup window passes it.
  [string]$ServerZip,
  # Account token from myzrok.io. zrok stores it. This installer does not.
  [string]$ZrokToken,
  [string]$LinkName = 'cotil-longhouse',
  [switch]$NoShortcut,
  # Passed by the setup window. Configures zrok even when this PC is already enabled.
  [switch]$Setup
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

# Unpacked BepInExPack_Valheim runtime. The release zip has it. A checkout uses BepInEx already on the server.
$BepInExBundle = Join-Path $PSScriptRoot 'bepinex'
if (-not (Test-Path -LiteralPath (Join-Path $BepInExBundle 'winhttp.dll'))) { $BepInExBundle = $null }

<#
.SYNOPSIS
  Tells the setup window which progress step is running.
#>
function Write-Step([string]$Name) {
  [Console]::Out.WriteLine("step:$Name")
  [Console]::Out.Flush()
}

<#
.SYNOPSIS
  Runs plan.mjs. The arguments are paths and commands, never a password.
#>
function Invoke-Plan([string[]]$Arguments) {
  if (-not $script:NodeExe) { throw 'Node.js is not installed.' }
  $output = & $script:NodeExe $Plan @Arguments
  if ($LASTEXITCODE -ne 0) { throw "node plan.mjs $($Arguments -join ' ') failed with exit code $LASTEXITCODE" }
  return $output
}

<#
.SYNOPSIS
  True when [Exe] is Node.js 26.13.0 or newer.
#>
function Test-NodeVersion([string]$Exe) {
  if (-not $Exe -or -not (Test-Path -LiteralPath $Exe)) { return $false }
  $raw = & $Exe -p "process.versions.node"
  if ($LASTEXITCODE -ne 0 -or -not $raw) { return $false }
  $parsed = $null
  return [version]::TryParse("$raw".Trim(), [ref]$parsed) -and $parsed -ge [version]'26.13.0'
}

<#
.SYNOPSIS
  Uses a Node.js already on the PC, or downloads the pinned copy into the dashboard folder.
#>
function Install-Node {
  Write-Step 'node'
  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  $bundled = Join-Path $InstallDir 'node\node.exe'
  if (Test-NodeVersion $bundled) { return $bundled }
  $onPath = Get-Command node -ErrorAction SilentlyContinue
  if ($onPath -and (Test-NodeVersion $onPath.Source)) { return $onPath.Source }
  $archive = Join-Path $env:TEMP "node-v$NodeVersion-win-x64.zip"
  $url = "https://nodejs.org/dist/v$NodeVersion/node-v$NodeVersion-win-x64.zip"
  Invoke-WebRequest -Uri $url -OutFile $archive -UseBasicParsing
  $hash = (Get-FileHash -Path $archive -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($hash -ne $NodeSha256) {
    Remove-Item $archive -Force -ErrorAction SilentlyContinue
    throw "The Node.js download has SHA-256 $hash, not the expected hash. Not installing it."
  }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $stage = Join-Path $env:TEMP ("node-" + [guid]::NewGuid().ToString('n'))
  New-Item -ItemType Directory -Force -Path $stage | Out-Null
  try {
    [IO.Compression.ZipFile]::ExtractToDirectory($archive, $stage)
    $dest = Join-Path $InstallDir 'node'
    if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
    Copy-Item -LiteralPath (Join-Path $stage "node-v$NodeVersion-win-x64") -Destination $dest -Recurse
  } finally {
    Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $archive -Force -ErrorAction SilentlyContinue
  }
  if (-not (Test-Path -LiteralPath $bundled)) { throw 'Node.js did not unpack.' }
  return $bundled
}

<#
.SYNOPSIS
  Finds an icon next to the script or in the setup folder.
#>
function Get-InstallerIcon([string]$Name) {
  foreach ($path in @((Join-Path $PSScriptRoot $Name), (Join-Path $PSScriptRoot "setup\$Name"))) {
    if (Test-Path -LiteralPath $path) { return $path }
  }
  return $null
}

<#
.SYNOPSIS
  Path of the setup program's icon, when the package includes one.
#>
function Get-SetupIconPath {
  Get-InstallerIcon 'setup.ico'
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
  Writes one desktop shortcut and returns its path.
#>
function Save-DesktopShortcut($Shell, [string]$Desktop, [string]$Name, [string]$Target, [string]$WorkingDirectory, [string]$Description, [string]$IconPath) {
  $link = Join-Path $Desktop $Name
  $shortcut = $Shell.CreateShortcut($link)
  $shortcut.TargetPath = $Target
  $shortcut.WorkingDirectory = $WorkingDirectory
  $shortcut.Description = $Description
  if ($IconPath -and (Test-Path -LiteralPath $IconPath)) { $shortcut.IconLocation = "$IconPath,0" }
  $shortcut.Save()
  return $link
}

<#
.SYNOPSIS
  Folder where Steam is installed, or null when Steam is not on this PC.
#>
function Get-SteamRoot {
  foreach ($key in @(
    'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam',
    'HKLM:\SOFTWARE\Valve\Steam',
    'HKCU:\Software\Valve\Steam'
  )) {
    $props = Get-ItemProperty -Path $key -ErrorAction SilentlyContinue
    if ($props.InstallPath) { return $props.InstallPath }
    if ($props.SteamPath) { return $props.SteamPath }
  }
  $fallback = 'C:\Program Files (x86)\Steam'
  if (Test-Path -LiteralPath (Join-Path $fallback 'steam.exe')) { return $fallback }
  return $null
}

<#
.SYNOPSIS
  Dedicated server folder that already has a start file, from the usual path or Steam's libraries.
#>
function Find-DedicatedServer([string]$SteamRoot) {
  $dirs = @($ServerDir)
  if ($SteamRoot) {
    $dirs += Join-Path $SteamRoot 'steamapps\common\Valheim dedicated server'
    $vdf = Join-Path $SteamRoot 'steamapps\libraryfolders.vdf'
    if (Test-Path -LiteralPath $vdf) {
      foreach ($match in [regex]::Matches([IO.File]::ReadAllText($vdf), '"path"\s+"([^"]+)"')) {
        $library = $match.Groups[1].Value -replace '\\\\', '\'
        $dirs += Join-Path $library 'steamapps\common\Valheim dedicated server'
      }
    }
  }
  foreach ($dir in $dirs) {
    if ($dir -and (Test-Path -LiteralPath (Join-Path $dir 'start_headless_server.bat'))) { return $dir }
  }
  return $null
}

<#
.SYNOPSIS
  Opens the Valheim dedicated server install in Steam, or says to install Steam first.
#>
function Request-DedicatedServer([string]$SteamRoot) {
  $exe = if ($SteamRoot) { Join-Path $SteamRoot 'steam.exe' } else { $null }
  if (-not $exe -or -not (Test-Path -LiteralPath $exe)) {
    throw 'Steam is not on this PC. Install Steam, then run this setup again.'
  }
  Start-Process 'steam://install/896660'
  throw 'Steam is installing the Valheim dedicated server. When that finishes, run this setup again.'
}

# Same zrok release scripts/start-valheim.ps1 installs. The hash is of that Windows download.
$NodeVersion = '26.13.0'
$NodeSha256 = 'dcc60d59a0746999f99064a01c020445d54d84228c691cdbf25b49ac3b59150a'
$ZrokVersion = '2.0.9'
$ZrokSha256 = '2780e799269d92e64da5c5bfda48e76d4464925bdfcb7a11deafb40c6f25ad84'
$Zrok = Join-Path $env:LOCALAPPDATA 'zrok2\zrok2.exe'

<#
.SYNOPSIS
  True when this PC has a zrok environment. status exits 0 before enable and only says to run enable.
#>
function Test-ZrokEnabled {
  # cmd hides zrok's own error text. PowerShell would otherwise stop on it.
  $output = & cmd.exe /c "`"$Zrok`" status 2>&1"
  $file = Join-Path $env:TEMP ("zrok-status-" + [guid]::NewGuid().ToString('n') + '.txt')
  [IO.File]::WriteAllText($file, ($output | Out-String), [Text.UTF8Encoding]::new($false))
  try {
    $answer = "$(Invoke-Plan @('zrok-enabled', $file))".Trim()
  } finally {
    Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue
  }
  return $answer -eq 'yes'
}

<#
.SYNOPSIS
  Installs the bundled BepInEx into the dedicated server when that server has no plugins folder.
#>
function Install-BundledBepInEx([string]$Destination) {
  $pluginsDir = Join-Path $Destination 'BepInEx\plugins'
  if (Test-Path -LiteralPath $pluginsDir) { return }
  if (-not $BepInExBundle) {
    throw "No BepInEx in $Destination. Use the ValheimDashboard-Setup.zip release, which installs it."
  }
  foreach ($name in @('winhttp.dll', 'doorstop_config.ini', 'BepInEx\core\BepInEx.dll')) {
    $path = Join-Path $BepInExBundle $name
    if (-not (Test-Path -LiteralPath $path)) { throw "The BepInEx package is missing $name." }
  }
  $destBep = Join-Path $Destination 'BepInEx'
  if (Test-Path -LiteralPath $destBep) { Remove-Item -LiteralPath $destBep -Recurse -Force }
  Copy-Item -LiteralPath (Join-Path $BepInExBundle 'BepInEx') -Destination $destBep -Recurse -Force
  Copy-Item -LiteralPath (Join-Path $BepInExBundle 'winhttp.dll') -Destination (Join-Path $Destination 'winhttp.dll') -Force
  Copy-Item -LiteralPath (Join-Path $BepInExBundle 'doorstop_config.ini') -Destination (Join-Path $Destination 'doorstop_config.ini') -Force
  New-Item -ItemType Directory -Force -Path $pluginsDir | Out-Null
  Write-Host "Installed BepInEx in $Destination"
}

<#
.SYNOPSIS
  Installs zrok, keeps an account that is already enabled, and reserves the friends' link name.
#>
function Install-ZrokShare([string]$Token, [string]$Name) {
  if (-not (Test-Path $Zrok)) {
    $archive = Join-Path $env:TEMP "zrok_$($ZrokVersion)_windows_amd64.tar.gz"
    $url = "https://github.com/openziti/zrok/releases/download/v$ZrokVersion/zrok_$($ZrokVersion)_windows_amd64.tar.gz"
    Invoke-WebRequest -Uri $url -OutFile $archive -UseBasicParsing
    $hash = (Get-FileHash -Path $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hash -ne $ZrokSha256) { throw "The zrok download has SHA-256 $hash, not the expected hash. Not installing it." }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Zrok) | Out-Null
    & tar.exe -xzf $archive -C (Split-Path -Parent $Zrok) zrok2.exe
    if ($LASTEXITCODE -ne 0) { throw "tar could not unpack zrok, exit code $LASTEXITCODE" }
    Remove-Item $archive -Force
  }
  if (Test-ZrokEnabled) {
    Write-Host 'zrok is already enabled. Keeping that account.'
  } elseif (-not $Token) {
    throw 'The server folder zip needs zrok-token.txt. That file is only required the first time zrok is set up.'
  } else {
    $enableOutput = & cmd.exe /c "`"$Zrok`" enable `"$Token`" --headless --description `"Valheim dashboard`" 2>&1"
    $enableCode = $LASTEXITCODE
    if ($enableCode -ne 0 -or -not (Test-ZrokEnabled)) {
      $detail = (($enableOutput | Out-String).Replace($Token, '')).Trim()
      throw "zrok did not accept the account token in zrok-token.txt. $detail"
    }
  }
  # Keeping the name fails when this account already has it, and that name is the one the link uses.
  & cmd.exe /c "`"$Zrok`" create name $Name >nul 2>&1" | Out-Null
  Write-Host "zrok link: https://$Name.shares.zrok.io"
}

trap {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}

if (-not $ServerZip) {
  $beside = Join-Path $PSScriptRoot 'server.zip'
  if (Test-Path -LiteralPath $beside) { $ServerZip = $beside }
}
if (-not $ServerZip) { throw 'Choose the server folder zip. server.zip next to setup is used when it is there.' }

Write-Step 'server'
$steamRoot = Get-SteamRoot
$foundServer = Find-DedicatedServer $steamRoot
if ($foundServer) { $ServerDir = $foundServer } else { Request-DedicatedServer $steamRoot }

foreach ($required in @($Plan, $DashboardBuild, $PluginDll, (Join-Path $ScriptsDir 'start-valheim.ps1'))) {
  if (-not (Test-Path $required)) { throw "Missing $required. Use the ValheimDashboard-Setup.zip release, or build the dashboard and the plugin first." }
}
$script:NodeExe = Install-Node

$LinkName = "$(Invoke-Plan @('link-name', $LinkName))".Trim()
[Console]::Out.WriteLine("link:$LinkName")
[Console]::Out.Flush()

Write-Step 'plugin'
$startFile = Join-Path $ServerDir 'start_headless_server.bat'
if (-not (Test-Path $startFile)) { throw "No start_headless_server.bat in $ServerDir" }
Install-BundledBepInEx $ServerDir
$pluginsDir = Join-Path $ServerDir 'BepInEx\plugins'
$pluginDest = Join-Path $pluginsDir 'ValheimDashboard.EventLog.dll'
Copy-Item -LiteralPath $PluginDll -Destination $pluginDest -Force
Write-Host "Installed the event log plugin at $pluginDest"

Write-Step 'dashboard'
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
  $packedStart = Join-Path $SaveDir 'start_headless_server.bat'
  if (-not (Test-Path -LiteralPath $packedStart)) {
    throw 'The server zip has no start_headless_server.bat. Package Valheim Server puts that file in the zip, and it has the server password.'
  }
  Copy-Item -LiteralPath $packedStart -Destination $startFile -Force
  Remove-Item -LiteralPath $packedStart -Force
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
foreach ($name in @('run.ps1', 'run.cmd', 'plan.mjs', 'readme.txt', 'readme.html', 'export.ps1', 'export.cmd')) {
  Copy-Item (Join-Path $PSScriptRoot $name) (Join-Path $InstallDir $name) -Force
}
$readmePictures = Join-Path $PSScriptRoot 'readme'
if (Test-Path -LiteralPath $readmePictures) {
  $destPictures = Join-Path $InstallDir 'readme'
  New-Item -ItemType Directory -Force -Path $destPictures | Out-Null
  Copy-Item (Join-Path $readmePictures '*') $destPictures -Force
}
foreach ($readmeName in @('readme.txt', 'readme.html')) {
  $readmePath = Join-Path $InstallDir $readmeName
  if (-not (Test-Path -LiteralPath $readmePath)) { continue }
  $readme = [IO.File]::ReadAllText($readmePath)
  $readme = [regex]::Replace($readme, 'https://[a-z0-9-]+\.shares\.zrok\.io', "https://$LinkName.shares.zrok.io")
  [IO.File]::WriteAllText($readmePath, $readme, [Text.UTF8Encoding]::new($false))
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

Write-Step 'zrok'
$tokenFile = Join-Path $SaveDir 'zrok-token.txt'
if (-not $ZrokToken -and (Test-Path -LiteralPath $tokenFile)) {
  $ZrokToken = [IO.File]::ReadAllText($tokenFile).Trim().TrimStart([char]0xFEFF)
}
if ($Setup -or $ZrokToken) {
  Install-ZrokShare $ZrokToken $LinkName
  if (Test-Path -LiteralPath $tokenFile) { Remove-Item -LiteralPath $tokenFile -Force }
  [IO.File]::WriteAllText((Join-Path $InstallDir 'link-name.txt'), $LinkName, [Text.UTF8Encoding]::new($false))
}

$iconPath = Get-SetupIconPath
if ($iconPath) { Copy-Item -LiteralPath $iconPath (Join-Path $InstallDir 'setup.ico') -Force }
$serverIcon = Get-InstallerIcon 'server.ico'
if ($serverIcon) { Copy-Item -LiteralPath $serverIcon (Join-Path $InstallDir 'server.ico') -Force }
$exportIcon = Get-InstallerIcon 'export.ico'
if ($exportIcon) { Copy-Item -LiteralPath $exportIcon (Join-Path $InstallDir 'export.ico') -Force }
if (-not $NoShortcut) {
  $desktop = Get-DesktopFolder
  $shell = New-Object -ComObject WScript.Shell
  $serverIconPath = Join-Path $InstallDir 'server.ico'
  if (-not (Test-Path -LiteralPath $serverIconPath)) { $serverIconPath = Join-Path $InstallDir 'setup.ico' }
  $serverLink = Save-DesktopShortcut $shell $desktop 'Valheim Server.lnk' (Join-Path $InstallDir 'run.cmd') $InstallDir 'Start the Valheim server, the dashboard, and the friends'' link' $serverIconPath
  $oldShortcut = Join-Path $desktop 'Valheim Dashboard.lnk'
  if (Test-Path -LiteralPath $oldShortcut) { Remove-Item -LiteralPath $oldShortcut -Force }
  $exportLink = Save-DesktopShortcut $shell $desktop 'Export Valheim Server.lnk' (Join-Path $InstallDir 'export.cmd') $InstallDir 'Zip this server and its logs' (Join-Path $InstallDir 'export.ico')
  Write-Host "Shortcut: $serverLink"
  Write-Host "Shortcut: $exportLink"
  $bundleCmd = Join-Path $PSScriptRoot 'bundle.cmd'
  $packageIcon = Get-InstallerIcon 'package.ico'
  if ((Test-Path -LiteralPath $bundleCmd) -and $packageIcon) {
    $packageLink = Save-DesktopShortcut $shell $desktop 'Package Valheim Server.lnk' $bundleCmd $PSScriptRoot 'Zip this server, the zrok token, and the published setup' $packageIcon
    Write-Host "Shortcut: $packageLink"
  }
}

Write-Host "Dashboard installed in $InstallDir. It listens on this PC only. See readme.txt there."
Write-Step 'done'
