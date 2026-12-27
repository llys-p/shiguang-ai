param([string]$Address)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$project = Join-Path $env:USERPROFILE 'Documents\ChatGPT\食光AI-微信预览8085'
$cfg = Join-Path $env:TEMP ("sg-wx-" + [guid]::NewGuid().ToString('N') + '.json')
$output = Join-Path $env:TEMP ("sg-wx-build-" + [guid]::NewGuid().ToString('N'))
$oldBase = $env:VITE_API_BASE
$oldPublic = $env:VITE_WX_PREVIEW_PUBLIC
$oldOutput = $env:UNI_OUTPUT_DIR
$relay = $null
try {
  if (-not $Address) { $Address = (Get-NetIPAddress -InterfaceAlias WLAN -AddressFamily IPv4 | Select-Object -First 1 -ExpandProperty IPAddress) }
  if (-not $Address) { throw '电脑还没有连接 Wi-Fi。' }
  if (-not (Test-Path (Join-Path $project 'project.config.json'))) { throw '找不到已导入微信开发者工具的食光 AI 预览目录。' }
  try { Invoke-RestMethod 'http://127.0.0.1:8085/api/catalog' -TimeoutSec 5 | Out-Null }
  catch { throw '未连接到 8085 后端。请先双击「启动食光AI.cmd」，网页打开后再启动手机预览。' }
  $busyPorts = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port
  $port = 18088..18100 | Where-Object { $_ -notin $busyPorts } | Select-Object -First 1
  if (-not $port) { throw '手机预览端口暂时都被占用。' }
  $node = (Get-Command node.exe -ErrorAction Stop).Source
  $relay = Start-Process -FilePath $node -WorkingDirectory $root -WindowStyle Hidden -PassThru -ArgumentList @('wx-preview.mjs', $Address, ('"' + $cfg + '"'), "$port")
  for ($i = 0; $i -lt 50 -and -not (Test-Path -LiteralPath $cfg); $i++) { Start-Sleep -Milliseconds 200 }
  if (-not (Test-Path -LiteralPath $cfg)) { throw '手机预览服务没有启动。请检查电脑 Wi-Fi 地址和端口。' }
  $settings = Get-Content -LiteralPath $cfg -Raw | ConvertFrom-Json
  $env:VITE_API_BASE = $settings.root
  $env:VITE_WX_PREVIEW_PUBLIC = $settings.publicKey
  $env:UNI_OUTPUT_DIR = $output
  Push-Location $root
  try { & npm.cmd run build:mp-weixin; if ($LASTEXITCODE -ne 0) { throw '小程序构建失败。' } }
  finally { Pop-Location }
  $built = Join-Path $output 'preview-request.js'
  if (-not (Test-Path $built) -or -not [IO.File]::ReadAllText($built).Contains($settings.publicKey)) { throw '预览构建与服务密钥不匹配。' }
  $frames = Join-Path $output 'recipe-video-previews.js'
  if (Test-Path $frames) {
    $origin = $settings.root -replace '/api$', ''
    [IO.File]::WriteAllText($frames, [IO.File]::ReadAllText($frames).Replace('/static/recipe-video-frames/', "$origin/static/recipe-video-frames/"))
  }
  & robocopy.exe $output $project /E /XD recipe-video-frames /XF *.md project.config.json project.private.config.json /NFL /NDL /NJH /NJS | Out-Null
  if ($LASTEXITCODE -ge 8) { throw '复制小程序预览文件失败。' }
  Write-Host "`n已准备好手机微信预览。电脑 Wi-Fi 地址 $Address。"
  Write-Host '请在微信开发者工具里打开食光AI，点击顶部「预览」，用手机微信扫一扫新二维码。'
  Write-Host '手机和电脑要连接同一个 Wi-Fi。此窗口保持打开，最长运行两小时。'
  Write-Host ('预计关闭时间 ' + $relay.StartTime.AddHours(2).ToString('HH:mm') + '。换网络后请重开预览并重新扫码。')
  $relay.WaitForExit()
} finally {
  if ($relay -and -not $relay.HasExited) { Stop-Process -Id $relay.Id }
  $env:VITE_API_BASE = $oldBase
  $env:VITE_WX_PREVIEW_PUBLIC = $oldPublic
  $env:UNI_OUTPUT_DIR = $oldOutput
}
