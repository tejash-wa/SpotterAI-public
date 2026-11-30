<#
.SYNOPSIS
  Deploys the SpotterAI hackathon web app (web/ + server/) to Google Cloud Run (SPT-38).

.DESCRIPTION
  Builds the repository Dockerfile with Cloud Build (`gcloud run deploy --source .`), so local
  Docker is not required. Secrets are read from Secret Manager at runtime and never enter the
  image, the web bundle, or this repository.

  Required before running (only the project owner can do these; see docs/DEVELOPMENT.md "Cloud Run deployment"):
    - a GCP project with billing enabled and a budget alert
    - `gcloud auth login`
    - Secret Manager secret `spotter-coach-access-token` (and optionally `sarvam-api-key`)

  The script enables the needed APIs, grants the Cloud Run runtime service account access to the
  secrets it uses, deploys, and then checks `/` and `/api/config` over the public HTTPS URL.

.EXAMPLE
  ./scripts/deploy-cloud-run.ps1 -ProjectId my-gcp-project -CoachApiBaseUrl https://spotterai-coach-dev.example.workers.dev

.EXAMPLE
  ./scripts/deploy-cloud-run.ps1 -ProjectId my-gcp-project -CoachApiBaseUrl https://... -DryRun
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$ProjectId,
  [Parameter(Mandatory = $true)][string]$CoachApiBaseUrl,
  [string]$Region = 'asia-south1',
  [string]$Service = 'spotterai',
  [int]$MinInstances = 1,
  [int]$MaxInstances = 2,
  [string]$CoachTokenSecret = 'spotter-coach-access-token',
  [string]$SarvamKeySecret = 'sarvam-api-key',
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot

function Invoke-Gcloud {
  param([string[]]$Arguments, [switch]$AllowFailure, [switch]$Mutating)
  if ($DryRun -and $Mutating) {
    Write-Host "[dry-run] gcloud $($Arguments -join ' ')"
    return ''
  }
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $output = & gcloud @Arguments 2>$null
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  if ($code -ne 0 -and -not $AllowFailure) {
    throw "gcloud $($Arguments[0..1] -join ' ') failed with exit code $code."
  }
  if ($code -ne 0) { return $null }
  return ($output -join "`n").Trim()
}

if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
  throw 'gcloud is not installed or not on PATH. Install the Google Cloud CLI, then run `gcloud auth login`.'
}

if ($CoachApiBaseUrl -notmatch '^https://') {
  throw 'CoachApiBaseUrl must be an https:// URL for the existing coach Worker.'
}
$CoachApiBaseUrl = $CoachApiBaseUrl.TrimEnd('/')

$account = Invoke-Gcloud -Arguments @('auth', 'list', '--filter=status:ACTIVE', '--format=value(account)') -AllowFailure
if (-not $account) {
  throw 'No active gcloud account. Run `gcloud auth login` first.'
}
Write-Host "Using gcloud account $account, project $ProjectId, region $Region."

Write-Host 'Enabling Cloud Run, Cloud Build, Artifact Registry, and Secret Manager APIs...'
Invoke-Gcloud -Mutating -Arguments @('services', 'enable', 'run.googleapis.com', 'cloudbuild.googleapis.com',
  'artifactregistry.googleapis.com', 'secretmanager.googleapis.com', "--project=$ProjectId") | Out-Null

$secretExists = {
  param([string]$Name)
  $null -ne (Invoke-Gcloud -Arguments @('secrets', 'describe', $Name, "--project=$ProjectId", '--format=value(name)') -AllowFailure)
}

if (-not (& $secretExists $CoachTokenSecret)) {
  throw "Secret '$CoachTokenSecret' was not found in project $ProjectId. Create it first (see docs/DEVELOPMENT.md 'Cloud Run deployment')."
}
$secretBindings = @("SPOTTER_COACH_ACCESS_TOKEN=${CoachTokenSecret}:latest")
$usedSecrets = @($CoachTokenSecret)
if (& $secretExists $SarvamKeySecret) {
  $secretBindings += "SARVAM_API_KEY=${SarvamKeySecret}:latest"
  $usedSecrets += $SarvamKeySecret
  Write-Host "Found '$SarvamKeySecret'; Sarvam speech will be enabled."
} else {
  Write-Host "No '$SarvamKeySecret' secret; deploying without SARVAM_API_KEY (browser speech fallback)."
}

$projectNumber = Invoke-Gcloud -Arguments @('projects', 'describe', $ProjectId, '--format=value(projectNumber)')
$runtimeAccount = "$projectNumber-compute@developer.gserviceaccount.com"
foreach ($secret in $usedSecrets) {
  Write-Host "Granting $runtimeAccount read access to '$secret'..."
  Invoke-Gcloud -Mutating -Arguments @('secrets', 'add-iam-policy-binding', $secret, "--project=$ProjectId",
    "--member=serviceAccount:$runtimeAccount", '--role=roles/secretmanager.secretAccessor', '--condition=None',
    '--quiet') | Out-Null
}

# `gcloud run deploy --source` builds with the default compute service account, which needs
# roles/run.builder in projects created after Cloud Build's default-account change (SPT-39).
Write-Host "Granting $runtimeAccount roles/run.builder for source builds..."
Invoke-Gcloud -Mutating -Arguments @('projects', 'add-iam-policy-binding', $ProjectId,
  "--member=serviceAccount:$runtimeAccount", '--role=roles/run.builder', '--condition=None', '--quiet') | Out-Null

$deployArgs = @(
  'run', 'deploy', $Service,
  '--source', $repoRoot,
  "--project=$ProjectId",
  "--region=$Region",
  '--allow-unauthenticated',
  "--min-instances=$MinInstances",
  "--max-instances=$MaxInstances",
  '--cpu=1',
  '--memory=512Mi',
  "--set-env-vars=SPOTTER_COACH_API_BASE_URL=$CoachApiBaseUrl",
  "--set-secrets=$($secretBindings -join ',')",
  '--quiet'
)
Write-Host "Deploying $Service from $repoRoot with Cloud Build (this takes a few minutes)..."
if ($DryRun) {
  Write-Host "[dry-run] gcloud $($deployArgs -join ' ')"
  Write-Host '[dry-run] Nothing was deployed.'
  return
}
& gcloud @deployArgs
if ($LASTEXITCODE -ne 0) { throw "gcloud run deploy failed with exit code $LASTEXITCODE." }

$url = Invoke-Gcloud -Arguments @('run', 'services', 'describe', $Service, "--project=$ProjectId", "--region=$Region",
  '--format=value(status.url)')
Write-Host "Service URL: $url"

$page = Invoke-WebRequest -Uri "$url/" -UseBasicParsing
Write-Host "GET / -> $($page.StatusCode)"
$config = Invoke-RestMethod -Uri "$url/api/config"
Write-Host "GET /api/config -> $($config | ConvertTo-Json -Compress)"
Write-Host 'Record this URL on SPT-36 and run the SPT-38 gate in docs/VERIFICATION.md on the demo phone.'
