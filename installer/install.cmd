@echo off
rem Installs the dashboard, copies the event log plugin into the dedicated server's BepInEx\plugins
rem folder, and puts a shortcut on the desktop. Arguments pass through to install.ps1.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
pause
