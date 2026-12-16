@echo off
rem Opens Valheim Dashboard Setup. The window asks for the Valheim server folder zip.
if "%~1"=="" (
  powershell.exe -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0install.ps1"
) else (
  powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
  if errorlevel 1 pause
)
