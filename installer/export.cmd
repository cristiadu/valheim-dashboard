@echo off
rem Double-click to zip this PC's Valheim server folder and its logs.
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0export.ps1"
