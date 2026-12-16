@echo off
rem Copies the dedicated server, moves the selected world, installs the dashboard and the plugin,
rem and puts a shortcut on the desktop. Arguments pass through to install.ps1.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
pause
