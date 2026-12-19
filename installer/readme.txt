Unzip this folder, then double-click Valheim Dashboard Setup.

Windows asks for administrator permission. The server zip in this same folder is already selected. Browse if you want a different zip. Type a friends' link name, then click Install. Leave "Start the server and the dashboard" checked, then click Finish.

Steam has to be on this PC. If the Valheim dedicated server is not installed, setup opens that install in Steam. When Steam finishes, run setup again. Setup installs Node.js when this PC does not already have version 26.13 or newer. It installs BepInEx on the dedicated server when that folder does not already have it, then copies the event log plugin there.

Valheim Server, on the desktop, starts the dedicated server, the dashboard, and the friends' link.
Export Valheim Server zips the server folder, start_headless_server.bat, and the logs.

On this PC   http://127.0.0.1:3000
Friends      https://cotil-longhouse.shares.zrok.io

The page on this PC opens with no password. A friend opens the friends link, clicks past the zrok notice the first time, and types the Valheim server password. That password is the -password value in start_headless_server.bat, in the dedicated server folder:

C:\Program Files (x86)\Steam\steamapps\common\Valheim dedicated server

The page remembers a friend for 30 days. To change the password, edit -password in that start file and start Valheim Server again. The world, the server log, and the plugin files are in C:\Valheim Server. The dashboard program is in %LOCALAPPDATA%\Valheim Dashboard.

The friends link is the dashboard. Joining the game still uses the server name and the same password. The dedicated server needs UDP ports 2456-2458 forwarded to this PC.

Where to look
  C:\Valheim Server\logs.txt                         the game server, the event log plugin, and BepInEx
  %LOCALAPPDATA%\Valheim Dashboard\dashboard.log     the dashboard
  %LOCALAPPDATA%\Valheim Dashboard\zrok.log          the friends' link
  %LOCALAPPDATA%\Valheim Dashboard\updater.log       package updates
  %LOCALAPPDATA%\Valheim Dashboard\readme.txt        this readme, with the link name chosen in setup

If setup stops
  Read the message in the setup window. Fix that, then run setup again from this same unzipped folder.
  Steam is not on this PC: install Steam, then run setup again.
  Steam is installing the Valheim dedicated server: wait until Steam finishes, then run setup again.
  Choose the server folder zip: keep server.zip in this folder, or browse to it.
  The server zip has no start_headless_server.bat: this zip was not made by Package Valheim Server. Ask for a new zip. That file has the server password and the launch line.
  The server zip has no worlds_local folder: the zip is not the Valheim server folder.
  The server folder zip needs zrok-token.txt: the zip has no zrok account token, and this PC has no zrok account enabled yet. Ask for a zip that includes zrok-token.txt.
  zrok did not accept the account token: the token in zrok-token.txt was refused. Ask for a new token from myzrok.io and a new zip.
  A download hash did not match: setup refused a Node.js or zrok download. Run setup again. If it fails the same way, the download was changed or incomplete.

If the server or the dashboard does not start
  Double-click Valheim Server on the desktop. The window shows the address on this PC and the friends' link.
  If the game server window does not open, read C:\Valheim Server\logs.txt and confirm start_headless_server.bat is in the dedicated server folder. Steam can replace that file when it updates the dedicated server. Run setup again from this folder to copy the packaged start file back.
  If http://127.0.0.1:3000 does not open, read dashboard.log. Node.js is missing when that log says so. Run setup again.
  If the Valheim Server window shows the friends' link as not running, read zrok.log. One reserved link name can be shared from only one PC at a time. Stop Valheim Server on the other PC that is using this link, then start it here.
  If a friend can open the link but the password is refused, open start_headless_server.bat and use the -password value. After the password is changed, start Valheim Server again so the dashboard reads the new value.
  If the dashboard opens but building, chat, or the other plugin events are missing, confirm ValheimDashboard.EventLog.dll is in BepInEx\plugins in the dedicated server folder, then read logs.txt for a plugin error. Nobody can be online while that plugin is replaced. The updater copies a new plugin when the server is empty.

To send the logs back, double-click Export Valheim Server. It saves ValheimServer.zip on the desktop.
