$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$java = Join-Path $root '运行程序\runtime\bin\java.exe'
$jar = Join-Path $root '运行程序\backend\kitchen-0.1.0.jar'
$html = Join-Path $root '运行程序\frontend\h5\index.html'
$modules = Join-Path $root '运行程序\runtime\lib\modules'
$state = Join-Path $root '.run'
$pidFile = Join-Path $state 'service.pid'
$portFile = Join-Path $state 'service.port'

if (-not (Test-Path -LiteralPath $java) -or -not (Test-Path -LiteralPath $jar) -or
    -not (Test-Path -LiteralPath $html) -or -not (Test-Path -LiteralPath $modules)) {
    throw '运行文件不完整，请重新解压整个共享文件夹。'
}
if ((Get-Item -LiteralPath $jar).Length -lt 1000000 -or
    (Get-Item -LiteralPath $modules).Length -lt 1000000) {
    throw '运行文件尚未完整下载。请安装 Git LFS 后执行 git lfs pull；GitHub 默认 ZIP 只含大文件指针。'
}
New-Item -ItemType Directory -Force -Path $state | Out-Null

if (Test-Path -LiteralPath $pidFile) {
    $savedPid = [int](Get-Content -LiteralPath $pidFile -Raw)
    $existing = Get-CimInstance Win32_Process -Filter "ProcessId = $savedPid" -ErrorAction SilentlyContinue
    if ($existing -and $existing.CommandLine -like '*运行程序/backend/kitchen-0.1.0.jar*' -and
        (Test-Path -LiteralPath $portFile)) {
        $savedPort = [int](Get-Content -LiteralPath $portFile -Raw)
        try {
            Invoke-WebRequest "http://127.0.0.1:$savedPort/api/ai/status" -UseBasicParsing -TimeoutSec 2 | Out-Null
            Start-Process "http://127.0.0.1:$savedPort/index.html"
            Write-Host "食光 AI 已运行：http://127.0.0.1:$savedPort/index.html"
            exit 0
        } catch { }
    }
}

$port = 8085..8095 | Where-Object {
    -not (Get-NetTCPConnection -LocalPort $_ -State Listen -ErrorAction SilentlyContinue)
} | Select-Object -First 1
if (-not $port) { throw '8085–8095 端口都被占用，请关闭占用程序后重试。' }

$process = Start-Process -FilePath $java -WorkingDirectory $root -WindowStyle Hidden -PassThru `
    -ArgumentList @('-jar', '运行程序/backend/kitchen-0.1.0.jar',
        '--spring.web.resources.static-locations=file:./运行程序/frontend/h5/', "--server.port=$port") `
    -RedirectStandardOutput (Join-Path $state 'service.out.log') `
    -RedirectStandardError (Join-Path $state 'service.err.log')

$ready = $false
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    if ($process.HasExited) { break }
    try {
        Invoke-WebRequest "http://127.0.0.1:$port/api/ai/status" -UseBasicParsing -TimeoutSec 2 | Out-Null
        $ready = $true
        break
    } catch { }
}
if (-not $ready) {
    throw '服务没有启动成功。请查看 .run\service.err.log。'
}
$process.Id | Set-Content -LiteralPath $pidFile
$port | Set-Content -LiteralPath $portFile
$url = "http://127.0.0.1:$port/index.html"
Write-Host "食光 AI 已启动：$url"
Write-Host '关闭此窗口不会停止服务；结束时双击「停止食光AI.cmd」。'
Start-Process $url
