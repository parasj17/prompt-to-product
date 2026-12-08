# One-time setup for Reel Cut: downloads ffmpeg (video editing) and whisper.cpp + a speech model (offline transcription).
# About 250 MB. Everything goes into .\tools next to this script. Nothing is installed system-wide.
$ErrorActionPreference = 'Stop'
$t = Join-Path $PSScriptRoot 'tools'
New-Item -ItemType Directory -Force $t | Out-Null

if (-not (Test-Path "$t\ffmpeg.exe")) {
  Write-Host 'Downloading ffmpeg ...'
  curl.exe -L --fail -o "$t\ffmpeg.zip" 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'
  Expand-Archive "$t\ffmpeg.zip" "$t\ff" -Force
  Get-ChildItem "$t\ff" -Recurse -Include ffmpeg.exe, ffprobe.exe | Copy-Item -Destination $t
  Remove-Item "$t\ffmpeg.zip", "$t\ff" -Recurse -Force
}
if (-not (Test-Path "$t\whisper-cli.exe")) {
  Write-Host 'Downloading whisper.cpp ...'
  curl.exe -L --fail -o "$t\whisper.zip" 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.7.6/whisper-bin-x64.zip'
  Expand-Archive "$t\whisper.zip" "$t\wh" -Force
  Get-ChildItem "$t\wh" -Recurse -Include *.exe, *.dll | Copy-Item -Destination $t
  Remove-Item "$t\whisper.zip", "$t\wh" -Recurse -Force
}
if (-not (Test-Path "$t\ggml-base.en.bin")) {
  Write-Host 'Downloading the English speech model (142 MB) ...'
  curl.exe -L --fail -o "$t\ggml-base.en.bin" 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin'
}
Write-Host "`nReady. Run:  node reelcut.js path\to\your-video.mp4" -ForegroundColor Green
