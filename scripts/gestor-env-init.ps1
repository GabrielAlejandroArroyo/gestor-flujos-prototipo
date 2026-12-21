# Inicializa .env desde plantilla (gestor-app)
param([switch]$Force)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lib/gestor-app-paths.ps1")

$GestorAppDir = Get-GestorAppDir
$Example = Join-Path $GestorAppDir ".env.example"
$EnvFile = Join-Path $GestorAppDir ".env"

if (-not (Test-Path $Example)) {
  Write-Error "Falta $Example"
}

if ((Test-Path $EnvFile) -and -not $Force) {
  Write-Host "Ya existe $EnvFile (usá -Force para sobrescribir)." -ForegroundColor Yellow
  exit 0
}

Copy-Item -LiteralPath $Example -Destination $EnvFile -Force

# Random SESSION_SECRET (64 hex chars); the value is never printed.
$secretBytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($secretBytes)
$rng.Dispose()
$sessionSecret = -join ($secretBytes | ForEach-Object { $_.ToString("x2") })
$envContent = Get-Content -LiteralPath $EnvFile -Raw
$envContent = [regex]::Replace($envContent, '(?m)^SESSION_SECRET=[ \t]*(?=\r?$)', "SESSION_SECRET=$sessionSecret")
Set-Content -LiteralPath $EnvFile -Value $envContent -NoNewline -Encoding utf8
Remove-Variable sessionSecret, secretBytes

Write-Host "Creado: $EnvFile" -ForegroundColor Green
Write-Host "SESSION_SECRET generado (no se muestra)."
Write-Host "Completá NEXT_PUBLIC_SUPABASE_* y SUPABASE_SERVICE_ROLE_KEY (proyecto personal)."
Write-Host "Luego: .\scripts\gestor.ps1 docker-up   o   .\scripts\gestor.ps1 dev"
