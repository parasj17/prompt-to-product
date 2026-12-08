# Builds Reel Monster from the command line, with no Android Studio.
# First run downloads a JDK 17, the Android command-line tools and Gradle (~1.5 GB) into %USERPROFILE%\.android-cli.
# Usage:  powershell -ExecutionPolicy Bypass -File build.ps1          (build only)
#         powershell -ExecutionPolicy Bypass -File build.ps1 -Install (build + install on a USB-connected phone)
param([switch]$Install)
$ErrorActionPreference = 'Stop'
$tools = Join-Path $env:USERPROFILE '.android-cli'
New-Item -ItemType Directory -Force $tools | Out-Null

function Get-Zip($url, $dest, $check) {
  if (Test-Path $check) { return }
  $zip = Join-Path $tools 'dl.zip'
  Write-Host "Downloading $url ..."
  curl.exe -L --fail -o $zip $url
  Expand-Archive $zip -DestinationPath $dest -Force
  Remove-Item $zip
}

# 1. JDK 17 (Eclipse Temurin)
Get-Zip 'https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jdk/hotspot/normal/eclipse' (Join-Path $tools 'jdk') (Join-Path $tools 'jdk')
$env:JAVA_HOME = (Get-ChildItem (Join-Path $tools 'jdk') -Directory | Select-Object -First 1).FullName
# 2. Android command-line tools
$sdk = Join-Path $tools 'sdk'
Get-Zip 'https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip' (Join-Path $sdk 'tmp') (Join-Path $sdk 'cmdline-tools\latest')
if (-not (Test-Path (Join-Path $sdk 'cmdline-tools\latest'))) {
  New-Item -ItemType Directory -Force (Join-Path $sdk 'cmdline-tools') | Out-Null
  Move-Item (Join-Path $sdk 'tmp\cmdline-tools') (Join-Path $sdk 'cmdline-tools\latest')
  Remove-Item (Join-Path $sdk 'tmp') -Recurse -Force
}
# 3. Gradle
Get-Zip 'https://services.gradle.org/distributions/gradle-8.7-bin.zip' $tools (Join-Path $tools 'gradle-8.7')

$env:ANDROID_HOME = $sdk
$env:PATH = "$env:JAVA_HOME\bin;$sdk\cmdline-tools\latest\bin;$sdk\platform-tools;$tools\gradle-8.7\bin;$env:PATH"

if (-not (Test-Path (Join-Path $sdk 'platforms\android-34'))) {
  Write-Host 'Accepting SDK licences and installing platform 34 ...'
  $yes = Join-Path $tools 'yes.txt'
  Set-Content $yes (('y' + "`r`n") * 30) -Encoding ascii
  cmd /c "`"$sdk\cmdline-tools\latest\bin\sdkmanager.bat`" --sdk_root=`"$sdk`" --licenses < `"$yes`"" | Out-Null
  cmd /c "`"$sdk\cmdline-tools\latest\bin\sdkmanager.bat`" --sdk_root=`"$sdk`" platform-tools platforms;android-34 build-tools;34.0.0 < `"$yes`""
}

Set-Content -Path (Join-Path $PSScriptRoot 'local.properties') -Value ("sdk.dir=" + $sdk.Replace('\', '/'))
Push-Location $PSScriptRoot
try { & gradle.bat assembleDebug --no-daemon } finally { Pop-Location }

$apk = Join-Path $PSScriptRoot 'app\build\outputs\apk\debug\app-debug.apk'
if (Test-Path $apk) {
  Copy-Item $apk (Join-Path $PSScriptRoot 'ReelMonster.apk') -Force
  Write-Host "`nBuilt: $(Join-Path $PSScriptRoot 'ReelMonster.apk')" -ForegroundColor Green
  if ($Install) { & adb.exe install -r $apk }
} else { Write-Host 'Build failed. See the errors above.' -ForegroundColor Red; exit 1 }
