param([string]$Address, [int]$Port = 8081, [int]$BackendPort = 8080)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    if (-not (Test-Path 'frontend/dist/build/h5/index.html')) {
        throw '网页构建不存在。请先运行 npm.cmd --prefix frontend run build:h5。'
    }
    if (-not $Address) {
        $Address = (Get-NetIPAddress -InterfaceAlias 'WLAN' -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress -notmatch '^(127|169\.254)\.' } |
            Select-Object -First 1 -ExpandProperty IPAddress)
    }
    if (-not $Address) { throw '未找到 WLAN 地址。请用 -Address 指定电脑当前局域网 IPv4 地址。' }
    try { Invoke-WebRequest "http://127.0.0.1:$BackendPort/api/catalog" -UseBasicParsing -TimeoutSec 5 | Out-Null }
    catch { throw '本机后端未运行。请先在另一个窗口执行 ./scripts/Start-DeepSeek.cmd 或 Start-Local.cmd。' }
    & node.exe 'scripts/phone-preview.mjs' $Address $Port $BackendPort
} finally {
    Pop-Location
}
