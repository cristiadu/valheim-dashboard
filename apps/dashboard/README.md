# Valheim dashboard

A small web server that runs on the Valheim server PC. It reads `logs.txt` as the game writes it and shows friends who is online, what happened and how the server is doing.

```mermaid
flowchart LR
  game[Valheim server] -->|writes| log[logs.txt]
  log -->|new lines every 2 s| tail[Log reader]
  tail --> state[Server state]
  state -->|/api/stream| page[Dashboard page]
  state -->|/api/status| json[JSON]
```

## Run it

In PowerShell, from the repo folder:

```powershell
pnpm install
pnpm --filter dashboard build
$env:LOG_FILE = "C:\Valheim Server\logs.txt"
node apps/dashboard/build
```

Then open `http://localhost:3000`.

### Keep it running

`scripts/start-valheim.ps1` starts the dashboard in its own window, shares it with zrok, and checks `main`
every 5 minutes. A commit that changes the dashboard or its packages rebuilds and restarts it. When the event log plugin changed and
nobody is online, it installs that plugin on the game server. It builds the dashboard if there is no build
yet, and starts it again 5 seconds after it stops. Its output goes to `dashboard.log`, in the same folder as
the server's `logs.txt`. The start script sets `HOST` to `127.0.0.1`, `DASHBOARD_PASSWORD` from the
Valheim server's `-password` in `start_headless_server.bat`, and `SERVER_DIR` and `REPO_ROOT` so the dashboard can
rewrite that start file and restart the game server.

```powershell
.\scripts\start-valheim.ps1
.\scripts\start-valheim.ps1 -LogFile "D:\Valheim\logs.txt" -Port 8080
```

If Windows blocks scripts, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

| Setting | Default | What it is |
| --- | --- | --- |
| `LOG_FILE` | `C:\Valheim Server\logs.txt` | The server's log file |
| `SERVER_UTC_OFFSET_MINUTES` | This PC's offset | The server clock's offset from UTC, for example `-420` for UTC−7 |
| `PORT` | `3000` | Port the dashboard listens on |
| `HOST` | `0.0.0.0` | Address it listens on. The start script sets `127.0.0.1`, so only this PC reaches it directly |
| `DASHBOARD_PASSWORD` | None | Password friends type on the password page when they come in through the shared link. The start script uses the Valheim server's `-password` from `start_headless_server.bat` |
| `SERVER_DIR` | None | Folder with `start_headless_server.bat`. The start script sets it. Without it, world settings cannot be read |
| `REPO_ROOT` | None | This repo, so a restart can run `scripts/start-valheim.ps1`. The start script sets it |

### Owner settings

The owner changes admins and settings from the shared link by typing an owner password and coming from the owner's own
IP address. Both go in `owner.txt` next to `logs.txt` (`C:\Valheim Server\owner.txt`), one per line:

```
password: the owner password, only you know it
ip: your IP address
```

Find your IP address by opening `https://api.ipify.org` in the browser you use for the shared link. Lines left empty mean
the owner can't sign in. The dashboard reads the file when it starts, so restart it after you change it. The file is not
in the repo, so keep it out of git.

### World settings

The Server tab shows the world preset, the five sliders (combat, death penalty, resources, raids, portals) and the four
checkboxes (`nobuildcost`, `playerevents`, `passivemobs`, `nomap`). The dedicated server has no day-only option. The
owner saves them into `start_headless_server.bat`. The server reads that file only when it starts, so a running server
restarts when nobody is online. A stopped server stays stopped. The name, password, world and port are left as they are.

## How it decides what is true

```mermaid
flowchart TD
  line[New log line] --> online{Last line under 15 min old<br/>and no clean stop?}
  online -->|yes| up[Online]
  online -->|no| down[Offline: nobody is shown online]
  newlog[New logs.txt while players are inside] --> crash[Their sessions end as a crash]
```

- Log times are the server PC's clock. They are stored in UTC and shown in each viewer's time zone.
- The event log plugin copies each run's log into log-history next to logs.txt, whether or not the dashboard is running. When the dashboard starts it reads every run there, then follows logs.txt. A run is lost only if the server ran without the plugin.

## Recipes tab

Each viewer plans what they want to make. A plan is a recipe and how many to make. For each item you tick it off or type how much you have. "Still to gather" adds up what every plan is missing.

```mermaid
flowchart LR
  pick[Pick a recipe and how many] --> plan[Plan]
  plan -->|tick or type what you have| left[Missing per item]
  left --> total[Still to gather, all plans]
```

- Plans are saved in the viewer's browser, so each friend has their own and the server stores nothing.
- When the dashboard starts, it downloads any missing item icons from the Valheim wiki into `item-icons` next to `logs.txt`, and serves them at `/icons/deer-hide.png`. The wiki blocks loading them from other sites. Until an icon is downloaded, the name shows alone.
- Recipes are a fixed list of common Valheim recipes at quality level 1, in `src/lib/recipes.ts`.
