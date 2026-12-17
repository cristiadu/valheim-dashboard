@echo off
rem Starts the copied Valheim server and the dashboard on this PC, then keeps the release packages up to date.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0run.ps1" %*
echo The dashboard updater stopped.
pause
