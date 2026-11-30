param(
  [switch]$SkipDownload
)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$cache = Join-Path $root '.build-tools/speech'
$assets = Join-Path $cache 'assets/models'
New-Item -ItemType Directory -Path $cache -Force | Out-Null

$downloads = @(
  @{
    Name = 'sherpa-onnx-1.13.8.aar'
    Url = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.13.8/sherpa-onnx-1.13.8.aar'
    Sha256 = '633C24321E06B1FE79FEAFA03EA16CBC0F8A286641E2DA3559BAC91BDB13BD96'
  },
  @{
    Name = 'sherpa-onnx-zipformer-small-en-2023-06-26.tar.bz2'
    Url = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-zipformer-small-en-2023-06-26.tar.bz2'
    Sha256 = 'C8BFF1091C26C49731CDDBCD60EF18061142EA11523DF1B73BF1B14451B9C15E'
  },
  @{
    Name = 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2'
    Url = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2'
    Sha256 = '7D1EFA2138A65B0B488DF37F8B89E3D91A60676E416F515B952358D83DFD347E'
  },
  @{
    Name = 'silero_vad.onnx'
    Url = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx'
    Sha256 = '9E2449E1087496D8D4CABA907F23E0BD3F78D91FA552479BB9C23AC09CBB1FD6'
  },
  @{
    Name = 'kokoro-int8-en-v0_19.tar.bz2'
    Url = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-en-v0_19.tar.bz2'
    Sha256 = 'C9F0DD393615805B0BAB050C340834D5E684E732AEC91C0E860CD30E982C08BD'
  }
)

foreach ($item in $downloads) {
  $target = Join-Path $cache $item.Name
  if (!(Test-Path -LiteralPath $target)) {
    if ($SkipDownload) { throw "Missing $($item.Name) in $cache" }
    Invoke-WebRequest -Uri $item.Url -OutFile $target
  }
  $actual = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
  if ($actual -ne $item.Sha256) { throw "SHA-256 mismatch for $($item.Name): $actual" }
  Write-Output "Verified $($item.Name): $actual"
}

$runtime = Join-Path $cache 'runtime'
if (!(Test-Path (Join-Path $runtime 'classes.jar'))) {
  New-Item -ItemType Directory -Path $runtime -Force | Out-Null
  tar -xf (Join-Path $cache 'sherpa-onnx-1.13.8.aar') -C $runtime
  if ($LASTEXITCODE -ne 0) { throw 'Failed to extract Sherpa ONNX AAR' }
}

$zipformer = Join-Path $cache 'sherpa-onnx-zipformer-small-en-2023-06-26'
$senseVoice = Join-Path $cache 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17'
$kokoro = Join-Path $cache 'kokoro-int8-en-v0_19'
if (!(Test-Path $zipformer)) {
  tar -xf (Join-Path $cache 'sherpa-onnx-zipformer-small-en-2023-06-26.tar.bz2') -C $cache
  if ($LASTEXITCODE -ne 0) { throw 'Failed to extract Zipformer model' }
}
if (!(Test-Path $kokoro)) {
  tar -xf (Join-Path $cache 'kokoro-int8-en-v0_19.tar.bz2') -C $cache
  if ($LASTEXITCODE -ne 0) { throw 'Failed to extract Kokoro model' }
}
if (!(Test-Path $senseVoice)) {
  tar -xf (Join-Path $cache 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2') -C $cache
  if ($LASTEXITCODE -ne 0) { throw 'Failed to extract SenseVoice model' }
}

$asrAssets = Join-Path $assets 'zipformer'
$senseVoiceAssets = Join-Path $assets 'sensevoice'
$vadAssets = Join-Path $assets 'vad'
$ttsAssets = Join-Path $assets 'kokoro'
New-Item -ItemType Directory -Path $asrAssets, $senseVoiceAssets, $vadAssets, $ttsAssets -Force | Out-Null
foreach ($name in @('encoder-epoch-99-avg-1.int8.onnx', 'decoder-epoch-99-avg-1.int8.onnx', 'joiner-epoch-99-avg-1.int8.onnx', 'tokens.txt')) {
  Copy-Item -LiteralPath (Join-Path $zipformer $name) -Destination (Join-Path $asrAssets $name) -Force
}
foreach ($name in @('model.int8.onnx', 'tokens.txt')) {
  Copy-Item -LiteralPath (Join-Path $senseVoice $name) -Destination (Join-Path $senseVoiceAssets $name) -Force
}
Copy-Item -LiteralPath (Join-Path $cache 'silero_vad.onnx') -Destination (Join-Path $vadAssets 'silero_vad.onnx') -Force
foreach ($name in @('model.int8.onnx', 'voices.bin', 'tokens.txt')) {
  Copy-Item -LiteralPath (Join-Path $kokoro $name) -Destination (Join-Path $ttsAssets $name) -Force
}
Copy-Item -LiteralPath (Join-Path $kokoro 'espeak-ng-data') -Destination $ttsAssets -Recurse -Force
Write-Output "Speech spike assets ready at $assets"
