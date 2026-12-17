@echo off
rem Double-click to zip this PC's Valheim server, the zrok token, and the setup program.
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0bundle.ps1"
