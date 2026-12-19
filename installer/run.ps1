<#
.SYNOPSIS
  Starts the dedicated server, the dashboard, and the zrok share, then keeps the public release packages current.
#>
param(
  # All starts the server, the dashboard and the zrok link, then checks the release. The other values are one window each.
  [ValidateSet('All', 'Dashboard', 'Link')]
  [string]$Part = 'All',
  # Dedicated server folder. The plugin is installed in its BepInEx\plugins folder.
  [string]$ServerDir = 'C:\Program Files (x86)\Steam\steamapps\common\Valheim dedicated server',
  # Port the dashboard listens on.
  [int]$Port = 3000
)

$ErrorActionPreference = 'Stop'

# Public repo. The release assets need no token.
$GitHubRepo = 'cristiadu/valheim-dashboard'

# Minutes between checks of the release packages.
$UpdateIntervalMinutes = 5

# Seconds to wait before starting the dashboard again after it stops.
$DashboardRestartSeconds = 5

# The dashboard program lives here. The game server stays in $ServerDir.
$InstallDir = $PSScriptRoot
$serverDirFile = Join-Path $InstallDir 'server-dir.txt'
if ((-not $PSBoundParameters.ContainsKey('ServerDir')) -and (Test-Path $serverDirFile)) {
  $savedServerDir = [IO.File]::ReadAllText($serverDirFile).Trim()
  if ($savedServerDir) { $ServerDir = $savedServerDir }
}

$Zrok = Join-Path $env:LOCALAPPDATA 'zrok2\zrok2.exe'
$LinkName = 'cotil-longhouse'
$linkFile = Join-Path $InstallDir 'link-name.txt'
if (Test-Path $linkFile) {
  $savedLink = [IO.File]::ReadAllText($linkFile).Trim()
  if ($savedLink) { $LinkName = $savedLink }
}

$Node = Join-Path $InstallDir 'node\node.exe'
if (-not (Test-Path -LiteralPath $Node)) {
  $onPath = Get-Command node -ErrorAction SilentlyContinue
  if (-not $onPath) { throw 'Node.js is missing. Run Valheim Dashboard Setup again.' }
  $Node = $onPath.Source
}

$Plan = Join-Path $InstallDir 'plan.mjs'
$DashboardEntry = Join-Path $InstallDir 'dashboard\build\index.js'
$DashboardLog = Join-Path $InstallDir 'dashboard.log'
$UpdaterLog = Join-Path $InstallDir 'updater.log'
$StateFile = Join-Path $InstallDir 'package-state.json'
$StartScript = Join-Path $InstallDir 'scripts\start-valheim.ps1'
$PluginDll = Join-Path $ServerDir 'BepInEx\plugins\ValheimDashboard.EventLog.dll'

<#
.SYNOPSIS
  Writes [Message] with the local time to the screen and appends it to updater.log.
#>
function Write-LogLine([string]$Message) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Message"
  Write-Host $line
  Add-Content -Path $UpdaterLog -Value $line
}

<#
.SYNOPSIS
  Turns on color and clickable links in this console. False when Windows will not allow it.
#>
function Enable-VirtualTerminal {
  if (-not ('ConsoleVT.Native' -as [type])) {
    Add-Type -Namespace ConsoleVT -Name Native -MemberDefinition @'
      [System.Runtime.InteropServices.DllImport("kernel32.dll")]
      public static extern IntPtr GetStdHandle(int nStdHandle);
      [System.Runtime.InteropServices.DllImport("kernel32.dll")]
      public static extern bool GetConsoleMode(IntPtr hConsoleHandle, out uint lpMode);
      [System.Runtime.InteropServices.DllImport("kernel32.dll")]
      public static extern bool SetConsoleMode(IntPtr hConsoleHandle, uint dwMode);
'@
  }
  $handle = [ConsoleVT.Native]::GetStdHandle(-11)
  $mode = [uint32]0
  if (-not [ConsoleVT.Native]::GetConsoleMode($handle, [ref]$mode)) { return $false }
  return [ConsoleVT.Native]::SetConsoleMode($handle, ($mode -bor 4))
}

<#
.SYNOPSIS
  A clickable [Url] for a console that supports links.
#>
function Format-ConsoleLink([string]$Url) {
  $esc = [char]27
  return ($esc + ']8;;' + $Url + $esc + '\' + $esc + '[36m' + $Url + $esc + '[0m' + $esc + ']8;;' + $esc + '\')
}

<#
.SYNOPSIS
  Prints the address on this PC and the public link.
#>
function Show-ValheimStatus([string]$LocalUrl, [string]$ShareUrl) {
  $esc = [char]27
  if (Enable-VirtualTerminal) {
    Write-Host ($esc + '[1;38;2;212;168;74mValheim Server' + $esc + '[0m')
    Write-Host ''
    Write-Host ('  ' + $esc + '[38;2;168;184;174mOn this PC' + $esc + '[0m  ' + (Format-ConsoleLink $LocalUrl))
    $publicLink = if ($ShareUrl) { Format-ConsoleLink $ShareUrl } else { $esc + '[33mnot running' + $esc + '[0m' }
    Write-Host ('  ' + $esc + '[38;2;168;184;174mPublic link' + $esc + '[0m  ' + $publicLink)
  } else {
    Write-Host 'Valheim Server' -ForegroundColor Yellow
    Write-Host ''
    Write-Host '  On this PC  ' -NoNewline -ForegroundColor DarkGray
    Write-Host $LocalUrl -ForegroundColor Cyan
    Write-Host '  Public link ' -NoNewline -ForegroundColor DarkGray
    if ($ShareUrl) { Write-Host $ShareUrl -ForegroundColor Cyan } else { Write-Host 'not running' -ForegroundColor Yellow }
  }
  Write-Host ''
}

<#
.SYNOPSIS
  Runs plan.mjs with [Arguments] and returns its output. [Arguments] are paths and commands, never a password.
#>
function Invoke-Plan([string[]]$Arguments) {
  $output = & $Node $Plan @Arguments
  if ($LASTEXITCODE -ne 0) { throw "node plan.mjs $($Arguments -join ' ') failed with exit code $LASTEXITCODE" }
  return $output
}

<#
.SYNOPSIS
  Counts players online, or returns $null when the dashboard does not answer.
#>
function Get-OnlineCount {
  try {
    $snapshot = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/status" -TimeoutSec 10
  } catch {
    return $null
  }
  return @($snapshot.sessions | Where-Object { -not $_.endUtc }).Count
}

<#
.SYNOPSIS
  Runs the dashboard and starts it again after it stops. It listens on this PC only.
#>
function Start-DashboardLoop {
  $Host.UI.RawUI.WindowTitle = 'Valheim dashboard'
  $launch = Invoke-Plan @('launch', (Join-Path $ServerDir 'start_headless_server.bat')) | ConvertFrom-Json
  if (-not $launch.logFile) { throw "The start file in $ServerDir has no -logFile." }
  $script:LogFile = $launch.logFile
  $env:LOG_FILE = $script:LogFile
  $env:PORT = "$Port"
  $env:HOST = '127.0.0.1'
  $env:SERVER_DIR = $ServerDir
  $env:REPO_ROOT = $InstallDir
  $env:DASHBOARD_PASSWORD = $launch.password
  while ($true) {
    Write-LogLine "Starting the dashboard on http://127.0.0.1:$Port"
    & cmd.exe /c "`"$Node`" `"$DashboardEntry`" >> `"$DashboardLog`" 2>&1"
    Write-LogLine "The dashboard stopped with exit code $LASTEXITCODE. Starting again in $DashboardRestartSeconds seconds."
    Start-Sleep -Seconds $DashboardRestartSeconds
  }
}

<#
.SYNOPSIS
  Downloads one release zip, checks its hash, and returns the path of the file.
#>
function Get-PackageZip([string]$Name, [string]$Url, [string]$ExpectedHash, [string]$Folder) {
  $zip = Join-Path $Folder $Name
  Invoke-WebRequest -Uri $Url -OutFile $zip -UseBasicParsing -Headers @{ 'User-Agent' = 'valheim-dashboard' }
  $hash = (Get-FileHash -Path $zip -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($hash -ne $ExpectedHash) { throw "The download of $Name has SHA-256 $hash, not $ExpectedHash." }
  return $zip
}

<#
.SYNOPSIS
  Stops the dashboard process so the next loop starts the updated files.
#>
function Stop-DashboardProcess {
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object { $_.CommandLine -like "*$DashboardEntry*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

<#
.SYNOPSIS
  Copies the event log plugin in when nobody is online. Returns $true when the installed hash can be saved.
#>
function Install-PluginZip([string]$Zip) {
  $folder = Join-Path (Split-Path $Zip -Parent) 'plugin'
  New-Item -ItemType Directory -Force -Path $folder | Out-Null
  & tar.exe -xf $Zip -C $folder
  if ($LASTEXITCODE -ne 0) { throw "tar could not unpack $Zip, exit code $LASTEXITCODE" }
  $dll = Join-Path $folder 'ValheimDashboard.EventLog.dll'
  $server = Get-Process -Name 'valheim_server' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($server) {
    $online = Get-OnlineCount
    if ($null -eq $online) {
      Write-LogLine 'Plugin update waiting: the dashboard did not answer, so nobody can tell who is online.'
      return $false
    }
    if ($online -gt 0) {
      Write-LogLine "Plugin update waiting: $online player(s) online."
      return $false
    }
    Write-LogLine 'Nobody is online. Stopping the game server to install the plugin.'
    & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $StartScript -ProcessId $server.Id
    if ($LASTEXITCODE -ne 0) { throw "Could not stop the game server, exit code $LASTEXITCODE" }
  }
  Copy-Item $dll $PluginDll -Force
  if ($server) {
    & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $StartScript -Part GameServer -ServerDir $ServerDir -LogFile $LogFile
  }
  Write-LogLine 'Installed the event log plugin.'
  return $true
}

<#
.SYNOPSIS
  Downloads dashboard.zip and event-log.zip when their published hashes differ from the installed ones.
#>
function Update-Packages {
  $headers = @{ 'User-Agent' = 'valheim-dashboard'; Accept = 'application/vnd.github+json' }
  $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$GitHubRepo/releases/latest" -Headers $headers -TimeoutSec 30
  $sumsAsset = @($release.assets) | Where-Object { $_.name -eq 'SHA256SUMS.txt' } | Select-Object -First 1
  if (-not $sumsAsset) {
    Write-LogLine 'No package sums in the latest release.'
    return
  }

  $folder = Join-Path $env:TEMP ("valheim-dashboard-" + [guid]::NewGuid().ToString('n'))
  New-Item -ItemType Directory -Force -Path $folder | Out-Null
  try {
    $sumsFile = Join-Path $folder 'SHA256SUMS.txt'
    Invoke-WebRequest -Uri $sumsAsset.browser_download_url -OutFile $sumsFile -UseBasicParsing -Headers @{ 'User-Agent' = 'valheim-dashboard' }
    if (-not (Test-Path $StateFile)) {
      [IO.File]::WriteAllText($StateFile, '{"dashboard":"","plugin":""}', [Text.UTF8Encoding]::new($false))
    }
    $names = @(Invoke-Plan @('updates', $StateFile, $sumsFile))
    if (-not $names) { return }

    $state = Get-Content $StateFile -Raw | ConvertFrom-Json
    foreach ($name in $names) {
      if (-not $name) { continue }
      $asset = @($release.assets) | Where-Object { $_.name -eq $name } | Select-Object -First 1
      if (-not $asset) { throw "The latest release has no $name" }
      $expected = "$(Invoke-Plan @('hash', $sumsFile, $name))".Trim()
      $zip = Get-PackageZip $name $asset.browser_download_url $expected $folder
      if ($name -eq 'dashboard.zip') {
        Stop-DashboardProcess
        if (Test-Path (Join-Path $InstallDir 'dashboard')) { Remove-Item (Join-Path $InstallDir 'dashboard') -Recurse -Force }
        & tar.exe -xf $zip -C $InstallDir
        if ($LASTEXITCODE -ne 0) { throw "tar could not unpack $zip, exit code $LASTEXITCODE" }
        $state.dashboard = "$expected".Trim()
        Write-LogLine 'Updated the dashboard package.'
      } elseif (Install-PluginZip $zip) {
        $state.plugin = "$expected".Trim()
      }
      [IO.File]::WriteAllText($StateFile, ($state | ConvertTo-Json), [Text.UTF8Encoding]::new($false))
    }
  } finally {
    Remove-Item $folder -Recurse -Force -ErrorAction SilentlyContinue
  }
}

<#
.SYNOPSIS
  Shares the dashboard with zrok and starts the share again after zrok stops.
#>
function Start-LinkLoop {
  $Host.UI.RawUI.WindowTitle = 'Valheim dashboard link (zrok)'
  $log = Join-Path $InstallDir 'zrok.log'
  while ($true) {
    if (-not (Get-Process -Name 'zrok2' -ErrorAction SilentlyContinue)) {
      & cmd.exe /c "`"$Zrok`" delete share public:$LinkName >nul 2>&1" | Out-Null
    }
    & cmd.exe /c "`"$Zrok`" share public http://127.0.0.1:$Port --name-selection public:$LinkName --open --headless 2>&1" |
      ForEach-Object { $_; Add-Content -LiteralPath $log -Value $_ -Encoding UTF8 }
    $stopped = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') zrok stopped with exit code $LASTEXITCODE. Starting again in 30 seconds."
    Write-Host $stopped
    Add-Content -LiteralPath $log -Value $stopped
    Start-Sleep -Seconds 30
  }
}

if ($Part -eq 'Dashboard') {
  Start-DashboardLoop
  return
}
if ($Part -eq 'Link') {
  Start-LinkLoop
  return
}

if (-not (Test-Path $StartScript)) { throw "Missing $StartScript. Run install.ps1 first." }

$launch = Invoke-Plan @('launch', (Join-Path $ServerDir 'start_headless_server.bat')) | ConvertFrom-Json
if (-not $launch.logFile) { throw "The start file in $ServerDir has no -logFile." }
$script:LogFile = $launch.logFile

if (-not (Get-Process -Name 'valheim_server' -ErrorAction SilentlyContinue)) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $StartScript -Part GameServer -ServerDir $ServerDir -LogFile $LogFile
}

$dashboardRunning = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
  Where-Object { $_.CommandLine -like "*run.ps1*-Part Dashboard*" }
if (-not $dashboardRunning) {
  $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Part Dashboard -ServerDir `"$ServerDir`" -Port $Port"
  Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -WorkingDirectory $InstallDir
}

$shareUrl = $null
if ((Test-Path $Zrok) -and -not (Get-Process -Name 'zrok2' -ErrorAction SilentlyContinue)) {
  $linkArguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Part Link -Port $Port"
  Start-Process -FilePath 'powershell.exe' -ArgumentList $linkArguments -WorkingDirectory $InstallDir
}
if (Test-Path $Zrok) { $shareUrl = "https://$LinkName.shares.zrok.io" }
Show-ValheimStatus "http://127.0.0.1:$Port" $shareUrl

$Host.UI.RawUI.WindowTitle = 'Valheim Server'
$mutex = New-Object System.Threading.Mutex($false, 'ValheimDashboardPackages')
$acquired = $false
try {
  $acquired = $mutex.WaitOne(0)
} catch [System.Threading.AbandonedMutexException] {
  $acquired = $true
}
if (-not $acquired) {
  Write-Host 'The package updater is already running.'
  return
}

try {
  while ($true) {
    try {
      Update-Packages
    } catch {
      Write-LogLine "Update failed: $_"
    }
    Add-Content -Path $UpdaterLog -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Checked the release packages."
    Start-Sleep -Seconds ($UpdateIntervalMinutes * 60)
  }
} finally {
  $mutex.ReleaseMutex()
}
