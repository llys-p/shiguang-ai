param([int]$Port = 8085, [int]$PhonePort = 8081, [string]$Address)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$previousKey = $env:AI_API_KEY
$previousUrl = $env:AI_CHAT_URL
$previousModel = $env:AI_MODEL
Push-Location $root
$backend = $null
$proxy = $null
try {
    if (Get-NetTCPConnection -State Listen -LocalPort $Port,$PhonePort -ErrorAction SilentlyContinue) {
        throw "端口 $Port 或 $PhonePort 已在使用，请先停止旧预览。"
    }
    if (-not (Test-Path 'backend/target/kitchen-0.1.0.jar') -or
        -not (Test-Path 'frontend/dist/build/h5/index.html')) {
        throw '缺少构建产物。请先执行 Start-DeepSeek.cmd -Rebuild 完成构建。'
    }
    if (-not $Address) {
        $Address = Get-NetIPAddress -InterfaceAlias 'WLAN' -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress -notmatch '^(127|169\.254)\.' } |
            Select-Object -First 1 -ExpandProperty IPAddress
    }
    if (-not $Address) { throw '未找到 WLAN 地址，请使用 -Address 指定本机局域网 IPv4。' }
    $localAddresses = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop | Select-Object -ExpandProperty IPAddress
    if ($Address -notin $localAddresses) { throw "地址 $Address 已不是本机 IPv4，请重新运行并省略 -Address。" }
    $java = Get-ChildItem "$env:LOCALAPPDATA/ShiguangDev/jdk/*/bin/java.exe" -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
    if (-not $java) {
        $command = Get-Command java.exe -ErrorAction SilentlyContinue
        if ($command) { $java = $command.Source }
    }
    if (-not $java) { throw '未找到 Java 17，请先运行本项目的环境安装或设置 PATH。' }
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    if (-not $env:AI_API_KEY) {
        $secret = Read-Host '请输入 DeepSeek API Key（输入时不显示）' -AsSecureString
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
        try { $env:AI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    }
    if (-not $env:AI_API_KEY) { throw '未输入 API Key。' }
    $env:AI_CHAT_URL = 'https://api.deepseek.com/chat/completions'
    $env:AI_MODEL = 'deepseek-flash'
    New-Item -ItemType Directory -Force '.run' | Out-Null
    Copy-Item 'backend/target/kitchen-0.1.0.jar' '.run/deepseek-background.jar' -Force
    $backend = Start-Process -FilePath $java -ArgumentList @('-jar','.run/deepseek-background.jar',"--server.port=$Port",'--spring.web.resources.static-locations=file:./frontend/dist/build/h5/') -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput ".run/deepseek-$Port.out.log" -RedirectStandardError ".run/deepseek-$Port.err.log"
    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 1
        try {
            $status = Invoke-RestMethod "http://127.0.0.1:$Port/api/ai/status" -TimeoutSec 2
            if ($status.configured -and $status.provider -eq 'DeepSeek') { $ready = $true; break }
        } catch { }
        if ($backend.HasExited) { break }
    }
    if (-not $ready) { throw 'DeepSeek 后端未能启动，请查看 .run/deepseek-*.err.log。' }
    $proxy = Start-Process -FilePath $node -ArgumentList @('scripts/phone-preview.mjs',$Address,$PhonePort,$Port) -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput ".run/phone-$PhonePort.out.log" -RedirectStandardError ".run/phone-$PhonePort.err.log"
    $phoneReady = $false
    for ($i = 0; $i -lt 10; $i++) {
        Start-Sleep -Seconds 1
        try {
            $status = Invoke-RestMethod "http://${Address}:$PhonePort/api/ai/status" -TimeoutSec 2
            if ($status.configured -and $status.provider -eq 'DeepSeek') { $phoneReady = $true; break }
        } catch { }
        if ($proxy.HasExited) { break }
    }
    if (-not $phoneReady) { throw '手机预览未能连接 DeepSeek 后端。' }
    Write-Host "后端已启动（PID $($backend.Id)）：http://127.0.0.1:$Port/index.html"
    Write-Host "手机预览已启动（PID $($proxy.Id)）：http://${Address}:$PhonePort/index.html"
    Write-Host '关闭当前终端后，两个服务仍会运行。'
} catch {
    if ($proxy -and -not $proxy.HasExited) { Stop-Process -Id $proxy.Id }
    if ($backend -and -not $backend.HasExited) { Stop-Process -Id $backend.Id }
    throw
} finally {
    if ($null -eq $previousKey) { Remove-Item Env:AI_API_KEY -ErrorAction SilentlyContinue } else { $env:AI_API_KEY = $previousKey }
    if ($null -eq $previousUrl) { Remove-Item Env:AI_CHAT_URL -ErrorAction SilentlyContinue } else { $env:AI_CHAT_URL = $previousUrl }
    if ($null -eq $previousModel) { Remove-Item Env:AI_MODEL -ErrorAction SilentlyContinue } else { $env:AI_MODEL = $previousModel }
    Pop-Location
}
