# Primera publicación Vercel + secrets GitHub (lee gestor-app/.env.local, no imprime secretos).
# Uso: .\scripts\vercel-publish-setup.ps1
# Requiere: gh en PATH, VERCEL_TOKEN en .env.local, Supabase/SESSION ya en .env.local para push a Vercel.

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lib/gestor-app-paths.ps1")
. (Join-Path $PSScriptRoot "lib/platino-guard.ps1")

$RepoRoot = Get-GestorRepoRoot -StartDir $PSScriptRoot
Assert-PersonalGitRemote -RepoRoot $RepoRoot
$GestorAppDir = Get-GestorAppDir -RepoRoot $RepoRoot
$envFile = Join-Path $GestorAppDir ".env.local"

if (-not (Test-Path $envFile)) {
  Write-Error "Falta gestor-app/.env.local. Copiá variables desde DEPLOY.md §6 (bloque plantilla)."
}

function Get-EnvLineValue([string]$Name) {
  $line = Get-Content $envFile | Where-Object { $_ -match "^\s*$([regex]::Escape($Name))=(.*)$" } | Select-Object -First 1
  if (-not $line) { return $null }
  return ($line -replace "^\s*$([regex]::Escape($Name))=", "").Trim()
}

$token = Get-EnvLineValue "VERCEL_TOKEN"
if (-not $token) {
  Write-Error "VERCEL_TOKEN vacío en .env.local. Creá uno en vercel.com/account/tokens y pegalo ahí."
}

$projectSlug = "gestor-flujos-prototipo"
Push-Location $GestorAppDir
try {
  $env:VERCEL_TOKEN = $token
  Write-Host "Enlazando proyecto $projectSlug..." -ForegroundColor Cyan
  npx --yes vercel@latest project create $projectSlug --token $env:VERCEL_TOKEN 2>$null
  if ($LASTEXITCODE -ne 0) { $global:LASTEXITCODE = 0 }
  npx --yes vercel@latest link --yes --project $projectSlug --token $env:VERCEL_TOKEN
  if ($LASTEXITCODE -ne 0) { throw "vercel link failed (exit $LASTEXITCODE)" }
  npx --yes vercel@latest git disconnect --yes --token $env:VERCEL_TOKEN 2>$null

  $vercelVars = @(
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SESSION_SECRET"
  )
  foreach ($name in $vercelVars) {
    $val = Get-EnvLineValue $name
    if (-not $val) {
      Write-Warning "Omito $name en Vercel (no está en .env.local)."
      continue
    }
    Write-Host "Vercel env: $name (production)..." -ForegroundColor DarkGray
    $val | npx --yes vercel@latest env add $name production --token $env:VERCEL_TOKEN --force 2>$null
  }

  $projPath = Join-Path $GestorAppDir ".vercel\project.json"
  if (-not (Test-Path $projPath)) { Write-Error "No se creó .vercel/project.json" }
  $proj = Get-Content $projPath | ConvertFrom-Json

  Pop-Location
  Push-Location $RepoRoot
  Write-Host "GitHub secrets..." -ForegroundColor Cyan
  $token | gh secret set VERCEL_TOKEN
  gh secret set VERCEL_ORG_ID --body $proj.orgId
  gh secret set VERCEL_PROJECT_ID --body $proj.projectId
  Write-Host "Listo. Corré el workflow Deploy Vercel (gestor-app) en GitHub Actions." -ForegroundColor Green
} finally {
  Pop-Location
  Remove-Item Env:VERCEL_TOKEN -ErrorAction SilentlyContinue
}