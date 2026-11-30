param(
  [switch] $Install,
  [switch] $Launch,
  [switch] $FieldTest
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$toolDir = Join-Path $repoRoot '.build-tools\ninja-1.13.2'
$zipPath = Join-Path $toolDir 'ninja-win.zip'
$ninjaPath = Join-Path $toolDir 'ninja.exe'
$expectedSha = '07FC8261B42B20E71D1720B39068C2E14FFCEE6396B76FB7A795FB460B78DC65'
$downloadUrl = 'https://github.com/ninja-build/ninja/releases/download/v1.13.2/ninja-win.zip'

if ($Launch -and -not $Install) { throw '-Launch requires -Install.' }
New-Item -ItemType Directory -Path $toolDir -Force | Out-Null
if (-not (Test-Path -LiteralPath $zipPath)) {
  Invoke-WebRequest -Uri $downloadUrl -OutFile $zipPath
}
$actualSha = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash
if ($actualSha -ne $expectedSha) {
  throw "Ninja archive SHA-256 mismatch: $actualSha (expected $expectedSha). Remove $zipPath and retry."
}
if (-not (Test-Path -LiteralPath $ninjaPath)) {
  Expand-Archive -LiteralPath $zipPath -DestinationPath $toolDir -Force
}
$version = (& $ninjaPath --version).Trim()
if ($version -ne '1.13.2') { throw "Expected Ninja 1.13.2; found $version." }
Write-Host "Verified Ninja $version archive SHA-256: $actualSha"

$sdkRoot = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
if (-not (Test-Path -LiteralPath $sdkRoot)) { throw "Android SDK not found at $sdkRoot" }
$env:ANDROID_HOME = $sdkRoot
$env:ANDROID_SDK_ROOT = $sdkRoot
$adb = Join-Path $sdkRoot 'platform-tools\adb.exe'
if ($Install -and -not (Test-Path -LiteralPath $adb)) { throw "ADB not found at $adb" }

Push-Location $repoRoot
$priorNoDotenv = $env:EXPO_NO_DOTENV
$priorFieldTest = $env:EXPO_PUBLIC_SPOTTER_FIELD_TEST
$priorBuildSha = $env:EXPO_PUBLIC_SPOTTER_BUILD_SHA
try {
  if ($FieldTest) {
    $env:EXPO_NO_DOTENV = '1'
    $env:EXPO_PUBLIC_SPOTTER_FIELD_TEST = '1'
    $env:EXPO_PUBLIC_SPOTTER_BUILD_SHA = (& git rev-parse --short HEAD).Trim()
  }
  if (-not (Test-Path -LiteralPath 'android\gradlew.bat')) {
    & npx expo prebuild --platform android --no-install
    if ($LASTEXITCODE -ne 0) { throw 'Expo prebuild failed.' }
  }
  Push-Location 'android'
  try {
    $task = if ($FieldTest) { ':app:assembleRelease' } else { ':app:assembleDebug' }
    & .\gradlew.bat "-Dspotter.ninja.path=$ninjaPath" -I '..\scripts\android-ninja.init.gradle' $task
    if ($LASTEXITCODE -ne 0) { throw 'Android build failed.' }
  } finally { Pop-Location }

  if ($Install) {
    $apk = if ($FieldTest) { 'android\app\build\outputs\apk\release\app-release.apk' } else { 'android\app\build\outputs\apk\debug\app-debug.apk' }
    & $adb install -r $apk
    if ($LASTEXITCODE -ne 0) { throw 'ADB install failed.' }
    if ($Launch) {
      if (-not $FieldTest) {
        try {
          $metro = Invoke-WebRequest -Uri 'http://127.0.0.1:8081/status' -UseBasicParsing -TimeoutSec 5
          if ($metro.StatusCode -ne 200) { throw "Metro returned HTTP $($metro.StatusCode)." }
        } catch {
          throw 'Metro is not reachable over IPv4 at 127.0.0.1:8081. Start npm start in another terminal before launching.'
        }
        & $adb reverse tcp:8081 tcp:8081
        if ($LASTEXITCODE -ne 0) { throw 'ADB reverse failed.' }
      }
      & $adb shell monkey -p ai.spotter.mobile 1
      if ($LASTEXITCODE -ne 0) { throw 'App launch failed.' }
      Write-Host $(if ($FieldTest) { 'Standalone field-test build launched.' } else { 'Metro is reachable over IPv4; development build launched.' })
    }
  }
} finally {
  $env:EXPO_NO_DOTENV = $priorNoDotenv
  $env:EXPO_PUBLIC_SPOTTER_FIELD_TEST = $priorFieldTest
  $env:EXPO_PUBLIC_SPOTTER_BUILD_SHA = $priorBuildSha
  Pop-Location
}
