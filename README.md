# Valheim dashboard

[![CI](https://github.com/cristiadu/valheim-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/cristiadu/valheim-dashboard/actions/workflows/ci.yml)

A little web page for our Valheim server. It runs on the PC that hosts the game, reads the server's log as
it's written, and shows friends who's online, who played when, who died, what got built, and when the
world last saved. It also has a recipe planner for working out what you still need to gather.

![The Hall tab](docs/screenshots/hall.png)

## Run it

You need [Node.js](https://nodejs.org) 26 or newer on the server PC.

**Double-click `scripts\start-valheim.cmd`.** It starts the dashboard and the friends' link when they are
not already running, then checks `main` every 5 minutes. A commit that changes the dashboard or its packages
rebuilds and restarts the dashboard.
When the event log plugin changed and nobody is online, it builds the plugin, asks the game server to save
and exit, copies the DLL in, and starts the server again. It only takes a commit once CI passed on it. The
first check builds the dashboard once and records the plugin already installed. Logs go next to
`C:\Valheim Server\logs.txt`.

## Install the package

The [latest release](https://github.com/cristiadu/valheim-dashboard/releases/latest) has `ValheimDashboard-Setup.zip`.
Downloading it needs no GitHub account. Setup installs Node.js when this PC does not already have version 26.13 or newer. If the Valheim
dedicated server tool is not installed, setup opens that install in Steam. If Steam is not on the PC, setup says to install Steam first. CI publishes that zip, plus `dashboard.zip` and `event-log.zip`, on every push to
`main`
([`.github/workflows/release-packages.yml`](.github/workflows/release-packages.yml)).

The world is not in that download. Before you zip the server folder for someone else, put your zrok account
token in a file named `zrok-token.txt` in that folder, one line and nothing else. That zip is the one you hand
over. The public GitHub download does not contain the token. Double-click `Valheim Dashboard Setup`. Windows
asks for administrator permission, then the setup window uses `server.zip` from that same folder. Browse to choose a different zip. It also asks for a friends' link
name. It reads `zrok-token.txt` from that zip. When zrok is already enabled, that account stays. The first time, it enables the token from the file, then removes the file from `C:\Valheim Server`.
The dedicated
server stays in `C:\Program Files (x86)\Steam\steamapps\common\Valheim dedicated server`. When that folder has no
BepInEx, setup installs it there, then copies the event log plugin to `BepInEx\plugins\ValheimDashboard.EventLog.dll`,
which is the only folder the dedicated server loads it from. Setup unpacks the server folder into `C:\Valheim Server` with the same files and
structure, and copies `start_headless_server.bat` from that zip onto the dedicated server. The world in that folder is the one the server starts. A shortcut on the desktop starts that server,
the dashboard, and the zrok link. Export Valheim Server, also on the desktop, zips that server folder, `start_headless_server.bat`, and the dashboard logs.

On this PC the dashboard is [http://127.0.0.1:3000](http://127.0.0.1:3000).
Friends open [https://cotil-longhouse.shares.zrok.io](https://cotil-longhouse.shares.zrok.io), or the link name chosen in setup.
Someone who opens the friends link types the Valheim server password. That password is the `-password` value in `start_headless_server.bat`.

Package Valheim Server, on this PC's desktop, zips this server folder, `start_headless_server.bat`, and the zrok token with the latest public setup program and saves `ValheimDashboard.zip` on the desktop. `installer/bundle.cmd` does the same thing. Setup writes the chosen friends link into that readme.

The shortcut checks the release every 5 minutes. A new `dashboard.zip` restarts the dashboard. A new
`event-log.zip` is copied into that same `BepInEx\plugins` folder when nobody is online. Both downloads are
public, so no token is used.

## Share it with friends

Friends open one link and type a password. They install nothing. The first time, make a free account at
[myzrok.io](https://myzrok.io), copy your account token, and run in PowerShell:

```powershell
.\scripts\start-valheim.ps1 -ZrokToken "<your token>"
```

Friends open [https://cotil-longhouse.shares.zrok.io](https://cotil-longhouse.shares.zrok.io), click past zrok's notice the first time, and type the
Valheim server's password on the dashboard's password page. The dashboard reads it from
`start_headless_server.bat`, so change it there and restart the dashboard. The page remembers them for 30
days. Pass `-LinkName` for another name in the link. Other settings are in
[apps/dashboard/README.md](apps/dashboard/README.md).

## Work on it

```powershell
pnpm install
$env:LOG_FILE = "C:\Valheim Server\logs.txt"
pnpm --filter dashboard dev   # live reload at http://localhost:5173
pnpm check                    # types
pnpm test                     # tests
pnpm coverage                 # tests, with unit and integration coverage
pnpm build                    # what CI runs last
```

## Learn more

- [How it works](docs/architecture.md)
- [Log lines it reads](docs/log-events.md), including the optional event log plugin
