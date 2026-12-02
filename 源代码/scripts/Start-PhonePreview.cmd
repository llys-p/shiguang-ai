@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-PhonePreview.ps1" %*
exit /b %ERRORLEVEL%
