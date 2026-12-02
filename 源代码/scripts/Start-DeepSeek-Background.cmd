@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-DeepSeek-Background.ps1" %*
exit /b %ERRORLEVEL%
