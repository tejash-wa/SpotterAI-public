<#
.SYNOPSIS
  Builds the signed SpotterAI Trusted Web Activity release APK (SPT-39) with Bubblewrap.

.DESCRIPTION
  `twa/twa-manifest.json` is the committed source of truth (package ai.spotter.web, Cloud Run host).
  This script copies it into `.tmp/twa`, fills in the local keystore path, regenerates the Android
  project with `bubblewrap update`, builds it with Gradle, aligns and signs it with the SDK build-tools,
  and copies the APK to -OutDir with its SHA-256.

  The upload keystore and its password file live OUTSIDE the repository, by default in
  %USERPROFILE%\.spotterai\android-signing\ (spotterai-upload.jks + spotterai-upload.password.txt).
  The password reaches apksigner through an environment variable and is never printed.

  Bubblewrap reads JDK 17 and Android SDK paths from %USERPROFILE%\.bubblewrap\config.json.

.PARAMETER IconOrigin
  Origin Bubblewrap downloads the launcher icons and web manifest from. Defaults to the Cloud Run origin; pass a local
  `node server/index.mjs` origin (for example http://localhost:3123) before the icons are deployed.

.EXAMPLE
  ./scripts/build-twa.ps1
#>
[CmdletBinding()]
param(
  [string]$IconOrigin = '',
  [string]$SigningDir = (Join-Path $env:USERPROFILE '.spotterai\android-signing'),
  [string]$OutDir = (Join-Path $env:USERPROFILE '.spotterai\apk'),
  [string]$BubblewrapVersion = '1.28.0'
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$keystore = Join-Path $SigningDir 'spotterai-upload.jks'
$passwordFile = Join-Path $SigningDir 'spotterai-upload.password.txt'
foreach ($required in @($keystore, $passwordFile)) {
  if (-not (Test-Path -LiteralPath $required)) { throw "Missing $required. Create the upload keystore first (docs/VERIFICATION.md, SPT-39)." }
}

$toolDir = Join-Path $repoRoot ".build-tools\bubblewrap-$BubblewrapVersion"
$bubblewrap = Join-Path $toolDir 'node_modules\.bin\bubblewrap.cmd'
if (-not (Test-Path -LiteralPath $bubblewrap)) {
  New-Item -ItemType Directory -Force $toolDir | Out-Null
  Push-Location $toolDir
  try {
    if (-not (Test-Path 'package.json')) { '{ "private": true }' | Set-Content -Encoding utf8 'package.json' }
    & npm install --no-audit --no-fund "@bubblewrap/cli@$BubblewrapVersion"
    if ($LASTEXITCODE -ne 0) { throw 'Installing Bubblewrap failed.' }
  } finally { Pop-Location }
}

$projectDir = Join-Path $repoRoot '.tmp\twa'
New-Item -ItemType Directory -Force $projectDir | Out-Null
$manifest = Get-Content -Raw (Join-Path $repoRoot 'twa\twa-manifest.json') | ConvertFrom-Json
$manifest.signingKey.path = $keystore
if ($IconOrigin) {
  $origin = $IconOrigin.TrimEnd('/')
  $manifest.iconUrl = "$origin/icons/icon-512.png"
  $manifest.maskableIconUrl = "$origin/icons/maskable-512.png"
  $manifest.webManifestUrl = "$origin/manifest.webmanifest"
}
$manifestPath = Join-Path $projectDir 'twa-manifest.json'
[System.IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json -Depth 10))

$sdkRoot = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$buildTools = Get-ChildItem (Join-Path $sdkRoot 'build-tools') -Directory | Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } |
  Sort-Object { [version]$_.Name } | Select-Object -Last 1
if (-not $buildTools) { throw "No stable Android build-tools found under $sdkRoot." }
$unsigned = Join-Path $projectDir 'app\build\outputs\apk\release\app-release-unsigned.apk'
$aligned = Join-Path $projectDir 'app-release-aligned.apk'
$signed = Join-Path $projectDir 'app-release-signed.apk'

Push-Location $projectDir
# Bubblewrap and Gradle log progress on stderr; Windows PowerShell would turn that into a terminating error.
$ErrorActionPreference = 'Continue'
$priorHome = $env:ANDROID_HOME
try {
  # `bubblewrap update` regenerates the Gradle project from the manifest. `bubblewrap build` is not used because
  # it insists on the SDK cmdline-tools and one exact build-tools version; these are the same steps it runs.
  & $bubblewrap update --skipVersionUpgrade --manifest $manifestPath
  if ($LASTEXITCODE -ne 0) { throw 'bubblewrap update failed.' }
  $env:ANDROID_HOME = $sdkRoot
  & .\gradlew.bat assembleRelease --no-daemon --stacktrace
  if ($LASTEXITCODE -ne 0) { throw 'Gradle assembleRelease failed.' }
  & (Join-Path $buildTools.FullName 'zipalign.exe') -f -p 4 $unsigned $aligned
  if ($LASTEXITCODE -ne 0) { throw 'zipalign failed.' }
  $env:SPOTTER_KS_PASS = (Get-Content -Raw -LiteralPath $passwordFile).Trim()
  & (Join-Path $buildTools.FullName 'apksigner.bat') sign --ks $keystore --ks-key-alias $manifest.signingKey.alias `
    --ks-pass env:SPOTTER_KS_PASS --key-pass env:SPOTTER_KS_PASS --out $signed $aligned
  if ($LASTEXITCODE -ne 0) { throw 'apksigner sign failed.' }
  & (Join-Path $buildTools.FullName 'apksigner.bat') verify --print-certs $signed | Select-String 'SHA-256'
} finally {
  Remove-Item Env:SPOTTER_KS_PASS -ErrorAction SilentlyContinue
  $env:ANDROID_HOME = $priorHome
  Pop-Location
  $ErrorActionPreference = 'Stop'
}

$sha = (& git -C $repoRoot rev-parse --short HEAD).Trim()
New-Item -ItemType Directory -Force $OutDir | Out-Null
$apk = Join-Path $OutDir "spotterai-twa-$($manifest.appVersionName)-$sha.apk"
Copy-Item -Force (Join-Path $projectDir 'app-release-signed.apk') $apk
$hash = (Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash
Write-Host "APK: $apk"
Write-Host "Size: $((Get-Item -LiteralPath $apk).Length) bytes"
Write-Host "SHA-256: $hash"
