$ErrorActionPreference = 'Stop'
$state = Join-Path $PSScriptRoot '.run'
$pidFile = Join-Path $state 'service.pid'
if (-not (Test-Path -LiteralPath $pidFile)) {
    Write-Host '没有找到由本文件夹启动的服务。'
    exit 0
}
$savedPid = [int](Get-Content -LiteralPath $pidFile -Raw)
$process = Get-CimInstance Win32_Process -Filter "ProcessId = $savedPid" -ErrorAction SilentlyContinue
if ($process -and $process.CommandLine -like '*运行程序/backend/kitchen-0.1.0.jar*') {
    Stop-Process -Id $savedPid -ErrorAction Stop
    Write-Host '食光 AI 已停止。'
} else {
    Write-Host '原服务已经结束；没有关闭其他进程。'
}
Remove-Item -LiteralPath $pidFile -Force
$portFile = Join-Path $state 'service.port'
if (Test-Path -LiteralPath $portFile) { Remove-Item -LiteralPath $portFile -Force }
