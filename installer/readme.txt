Unzip this folder and double-click Valheim Dashboard Setup. Windows will ask for administrator permission. Leave the server zip selected, pick a public link name, and click Install. Then click Finish. Open readme.html for the same steps with pictures.

The progress bars are the install:
  1. Check the dedicated server. Finds it, or opens Steam if it is missing.
  2. Install Node.js. Node.js is the program that runs the dashboard. Setup uses the copy already on this PC, or downloads one.
  3. Install BepInEx and the plugin. BepInEx is what lets the dedicated server load the event log plugin. Setup installs BepInEx if the server does not have it, then copies the plugin in.
  4. Install the dashboard. Unpacks the server zip into C:\Valheim Server and installs the dashboard.
  5. Set up zrok. Turns on the public link, then deletes the token file. zrok keeps the account.

You need Steam. If the dedicated server is missing, setup opens Steam and asks you to run setup again when that install finishes.

After that, Valheim Server on the desktop starts the game server, the dashboard, and the public link.

On this PC    http://127.0.0.1:3000
Public link   https://cotil-longhouse.shares.zrok.io

Friends open the public link, click past the zrok notice, and type the password. The dashboard password is the server password. The server password is the one already in start_headless_server.bat. The world and the server log are in C:\Valheim Server.

If something goes wrong
  Setup shows the problem in its window. Fix that and run setup again from this folder.
  If Steam says it is still installing the dedicated server, wait and run setup again.
  If the zip has no start_headless_server.bat, ask for a new zip from Package Valheim Server. The server password is in that file.
  If the public link does not open, look at zrok.log in %LOCALAPPDATA%\Valheim Dashboard. Only one PC can use that link at a time.
  If the page opens and the password is refused, type the password already in start_headless_server.bat, then start Valheim Server again.
  If the game server does not start, read C:\Valheim Server\logs.txt. Steam can replace the start file on an update. Running setup again puts the packaged one back.

To send the logs back, double-click Export Valheim Server. It saves ValheimServer.zip on the desktop.
