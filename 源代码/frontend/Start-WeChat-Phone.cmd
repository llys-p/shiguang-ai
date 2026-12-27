@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-WeChat-Phone.ps1"
if errorlevel 1 pause
