param([switch]$Rebuild, [int]$Port = 8080)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $localAppData = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA }
                    else { Join-Path $env:USERPROFILE 'AppData\Local' }
    $toolDir = Join-Path $localAppData 'ShiguangDev'
    $java = $null
    if ($env:JAVA_HOME) {
        $candidate = Join-Path $env:JAVA_HOME 'bin/java.exe'
        if (Test-Path -LiteralPath $candidate) { $java = $candidate }
    }
    if (-not $java) {
        $jdkRoots = @(
            (Join-Path $localAppData 'ShiguangDev\jdk'),
            (Join-Path $env:USERPROFILE 'AppData\Local\ShiguangDev\jdk')
        ) | Select-Object -Unique
        foreach ($jdkRoot in $jdkRoots) {
            if (-not (Test-Path -LiteralPath $jdkRoot)) { continue }
            foreach ($jdk in (Get-ChildItem -LiteralPath $jdkRoot -Directory)) {
                $candidate = Join-Path $jdk.FullName 'bin/java.exe'
                if (Test-Path -LiteralPath $candidate) { $java = $candidate; break }
            }
            if ($java) { break }
        }
    }
    if (-not $java) {
        $command = Get-Command java.exe -ErrorAction SilentlyContinue
        if ($command) { $java = $command.Source }
    }
    if (-not $java) { throw '未找到 Java。请确认本机 ShiguangDev/jdk 文件夹仍在，或设置 JAVA_HOME。' }
    $env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $java)
    $jar = 'backend/target/kitchen-0.1.0.jar'
    if ($Rebuild -or -not (Test-Path $jar)) {
        $maven = Get-Command mvn.cmd -ErrorAction SilentlyContinue
        if ($maven) { $mvn = $maven.Source }
        else { $mvn = (Get-ChildItem "$toolDir/maven/*/bin/mvn.cmd" | Select-Object -First 1).FullName }
        & $mvn -B -ntp -f backend/pom.xml package
        if ($LASTEXITCODE) { throw 'Backend build failed.' }
    }
    if ($Rebuild -or -not (Test-Path 'frontend/dist/build/h5/index.html') -or -not (Test-Path 'frontend/dist/build/mp-weixin/app.json')) {
        & npm.cmd --prefix frontend ci --no-fund --no-audit
        if ($LASTEXITCODE) { throw 'Frontend dependency install failed.' }
        foreach ($target in 'build:h5','build:mp-weixin') {
            & npm.cmd --prefix frontend run $target
            if ($LASTEXITCODE) { throw "Frontend build failed ($target)." }
        }
    }
    New-Item -Force -ItemType Directory '.run' | Out-Null
    Copy-Item -LiteralPath $jar -Destination '.run/preview.jar' -Force
    Write-Host "Local preview: http://127.0.0.1:$Port/index.html"
    Write-Host 'Weixin DevTools import directory: frontend/dist/build/mp-weixin'
    & $java -jar '.run/preview.jar' '--spring.web.resources.static-locations=file:./frontend/dist/build/h5/' "--server.port=$Port"
    if ($LASTEXITCODE) { throw 'Local backend stopped with an error.' }
} finally {
    Pop-Location
}
