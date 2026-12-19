Unzip this folder and double-click Valheim Dashboard Setup. Windows will ask for administrator permission. Leave the server zip selected, pick a friends' link name, and click Install. Then click Finish.

You need Steam. If the dedicated server is missing, setup opens Steam and asks you to run setup again when that install finishes.

After that, Valheim Server on the desktop starts the game server, the dashboard, and the friends' link.

On this PC   http://127.0.0.1:3000
Friends      https://cotil-longhouse.shares.zrok.io

This PC opens the page with no password. Friends open the link, click past the zrok notice, and type the password. The dashboard password is the server password. The server password is the one already in start_headless_server.bat. The world and the server log are in C:\Valheim Server.

If something goes wrong
  Setup shows the problem in its window. Fix that and run setup again from this folder.
  If Steam says it is still installing the dedicated server, wait and run setup again.
  If the zip has no start_headless_server.bat, ask for a new zip from Package Valheim Server. The server password is in that file.
  If the friends' link does not open, look at zrok.log in %LOCALAPPDATA%\Valheim Dashboard. Only one PC can use that link at a time.
  If the page opens and the password is refused, type the password already in start_headless_server.bat, then start Valheim Server again.
  If the game server does not start, read C:\Valheim Server\logs.txt. Steam can replace the start file on an update. Running setup again puts the packaged one back.

To send the logs back, double-click Export Valheim Server. It saves ValheimServer.zip on the desktop.
