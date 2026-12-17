<#
.SYNOPSIS
  Starts the dedicated server and the dashboard on this PC, shares the dashboard with zrok, then keeps the
  dashboard and the event log plugin in sync with the packages on the public GitHub release.

.EXAMPLE
  .\run.ps1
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

$Plan = Join-Path $InstallDir 'plan.mjs'
$DashboardEntry = Join-Path $InstallDir 'dashboard\build\index.js'
$DashboardLog = Join-Path $InstallDir 'dashboard.log'
$UpdaterLog = Join-Path $InstallDir 'updater.log'
$StateFile = Join-Path $InstallDir 'package-state.json'
$StartScript = Join-Path $InstallDir 'scripts\start-valheim.ps1'
$ExposeFile = Join-Path $InstallDir 'EXPOSE.txt'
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
  Runs plan.mjs with [Arguments] and returns its output. [Arguments] are paths and commands, never a password.
#>
function Invoke-Plan([string[]]$Arguments) {
  $output = & node $Plan @Arguments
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
    & cmd.exe /c "node `"$DashboardEntry`" >> `"$DashboardLog`" 2>&1"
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
    # A share left from an earlier run keeps the name, and zrok then refuses it. With no zrok running, that share is stale.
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

if (Get-Process -Name 'valheim_server' -ErrorAction SilentlyContinue) {
  Write-Host 'Game server: already running. This does not stop it.'
} else {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $StartScript -Part GameServer -ServerDir $ServerDir -LogFile $LogFile
  Write-Host 'Game server: started.'
}

$dashboardRunning = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
  Where-Object { $_.CommandLine -like "*run.ps1*-Part Dashboard*" }
if ($dashboardRunning) {
  Write-Host 'Dashboard: already running.'
} else {
  $arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Part Dashboard -ServerDir `"$ServerDir`" -Port $Port"
  Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -WorkingDirectory $InstallDir
  Write-Host 'Dashboard: started.'
}

if (-not (Test-Path $Zrok)) {
  Write-Host 'Link: zrok is not installed. Run setup again and paste the account token from myzrok.io.'
} elseif (Get-Process -Name 'zrok2' -ErrorAction SilentlyContinue) {
  Write-Host "Link: already running, for https://$LinkName.shares.zrok.io."
} else {
  $linkArguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Part Link -Port $Port"
  Start-Process -FilePath 'powershell.exe' -ArgumentList $linkArguments -WorkingDirectory $InstallDir
  Write-Host "Link: started, for https://$LinkName.shares.zrok.io."
}

Write-Host "Dashboard: http://127.0.0.1:$Port"
if (Test-Path $ExposeFile) { Get-Content -Path $ExposeFile | ForEach-Object { Write-Host $_ } }

$Host.UI.RawUI.WindowTitle = 'Valheim dashboard packages'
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
    Write-Host "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Checked the release packages. Next check in $UpdateIntervalMinutes minutes."
    Start-Sleep -Seconds ($UpdateIntervalMinutes * 60)
  }
} finally {
  $mutex.ReleaseMutex()
}
