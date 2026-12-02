param([switch]$Rebuild, [int]$Port = 8080)
$ErrorActionPreference = 'Stop'
$previousKey = $env:AI_API_KEY
$previousUrl = $env:AI_CHAT_URL
$previousModel = $env:AI_MODEL
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if ($listener) { throw "本机 $Port 端口已有预览服务。请先停止旧服务，再启动 DeepSeek 版。" }
    if (-not $env:AI_API_KEY) {
        $secret = Read-Host '请输入 DeepSeek API Key（输入时不显示）' -AsSecureString
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
        try { $env:AI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    }
    if (-not $env:AI_API_KEY) { throw '未输入 API Key。' }
    $env:AI_CHAT_URL = 'https://api.deepseek.com/chat/completions'
    $env:AI_MODEL = 'deepseek-flash'
    & ./scripts/Start-Local.ps1 -Rebuild:$Rebuild -Port $Port
} finally {
    if ($null -eq $previousKey) { Remove-Item Env:AI_API_KEY -ErrorAction SilentlyContinue } else { $env:AI_API_KEY = $previousKey }
    if ($null -eq $previousUrl) { Remove-Item Env:AI_CHAT_URL -ErrorAction SilentlyContinue } else { $env:AI_CHAT_URL = $previousUrl }
    if ($null -eq $previousModel) { Remove-Item Env:AI_MODEL -ErrorAction SilentlyContinue } else { $env:AI_MODEL = $previousModel }
    Pop-Location
}
