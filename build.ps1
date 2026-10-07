# 构建智校园 APK。
#
# Windows 上 AGP 无法处理含非 ASCII 字符的项目路径（b.android.com/95764），
# 因此本脚本先把工程镜像到纯 ASCII 工作区再构建，最后把 APK 拷回工程目录。

param(
    [string]$ToolsRoot = '',
    [string]$SdkPath = '',
    [string]$GradlePath = '',
    [string]$WorkRoot = ''
)

$ErrorActionPreference = 'Stop'

$deliver = $PSScriptRoot
$repoRoot = $null
if (-not $ToolsRoot) {
    $cursor = [System.IO.DirectoryInfo]$deliver
    while ($null -ne $cursor) {
        $candidateTools = Join-Path $cursor.FullName '.android-build-tools'
        if (Test-Path -LiteralPath $candidateTools) { $repoRoot = $cursor.FullName; break }
        $cursor = $cursor.Parent
    }
    if ($repoRoot) { $ToolsRoot = Join-Path $repoRoot '.android-build-tools' }
}

if (-not $SdkPath) {
    $SdkPath = if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT }
        elseif ($env:ANDROID_HOME) { $env:ANDROID_HOME }
        else { Join-Path (Join-Path $env:USERPROFILE 'Desktop') 'zhixiaoyuan-sdk' }
}
if (-not $GradlePath) {
    if ($ToolsRoot) { $GradlePath = Join-Path $ToolsRoot 'gradle-8.7\bin\gradle.bat' }
    else {
        $gradleCommand = Get-Command gradle -ErrorAction SilentlyContinue
        if ($gradleCommand) { $GradlePath = $gradleCommand.Source }
    }
}

$work = if ($WorkRoot) { Join-Path $WorkRoot 'android-app' }
    else { Join-Path (Join-Path $env:TEMP 'zhixiaoyuan-build-work') 'android-app' }
$sdk = $SdkPath
$gradle = $GradlePath

if (-not $sdk -or -not (Test-Path -LiteralPath $sdk)) { throw "找不到 Android SDK。请传入 -SdkPath 或设置 ANDROID_SDK_ROOT: $sdk" }
if (-not $gradle -or -not (Test-Path -LiteralPath $gradle)) { throw "找不到 Gradle。请传入 -GradlePath，或传入包含 gradle-8.7 的 -ToolsRoot: $gradle" }

New-Item -ItemType Directory -Force -Path $work | Out-Null
robocopy $deliver $work /E /XD build .gradle .idea /NFL /NDL /NJH /NJS /NP | Out-Null
if ($sdk -match '[^\x00-\x7F]') {
    throw "Android SDK path must use ASCII characters. Use an ASCII SDK path: $sdk"
}
$encodedSdk = $sdk.Replace('\', '\\')
Set-Content -Path (Join-Path $work 'local.properties') -Value "sdk.dir=$encodedSdk" -Encoding ascii

$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
Push-Location $work
try {
    & $gradle assembleDebug --console=plain
    if ($LASTEXITCODE -ne 0) { throw "构建失败，退出码 $LASTEXITCODE" }
} finally {
    Pop-Location
}

$apk = Join-Path $work 'app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path $apk)) { throw "没有生成 APK: $apk" }
$target = [System.IO.Path]::Combine($deliver, 'build', 'zhixiaoyuan-debug.apk')
New-Item -ItemType Directory -Force -Path (Split-Path $target -Parent) | Out-Null
[System.IO.File]::Copy($apk, $target, $true)

$hash = (Get-FileHash $target -Algorithm SHA256).Hash
Write-Host "APK: $target"
Write-Host "SHA256: $hash"
