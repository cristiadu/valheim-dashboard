@echo off
rem Opens Valheim Dashboard Setup. Double-clicking the setup program asks Windows for administrator permission.
if "%~1"=="" (
  if exist "%~dp0Valheim Dashboard Setup.exe" (
    "%~dp0Valheim Dashboard Setup.exe"
  ) else (
    powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0install.ps1"
  )
) else (
  powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
  if errorlevel 1 pause
)
