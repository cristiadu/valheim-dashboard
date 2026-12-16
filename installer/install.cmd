@echo off
rem Installs the dashboard, copies the event log plugin into the dedicated server's BepInEx\plugins
rem folder, unpacks a Valheim server folder zip into C:\Valheim Server, and puts a shortcut on the desktop.
rem Arguments pass through to install.ps1.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
pause
