# Cursor beforeShellExecution — Windows-first; siempre una línea JSON en stdout.
# Generado desde core/; no editar en adapters/.
$ErrorActionPreference = 'Stop'

function Emit-Allow {
  [Console]::Out.WriteLine('{"permission":"allow"}')
  exit 0
}

function Emit-Deny([string]$Message) {
  if (-not $Message) { $Message = 'Bloqueado por el guard del kit (commit/push).' }
  $safe = ($Message -replace '\\', '\\\\' -replace '"', '\"' -replace "`r", '' -replace "`n", ' ')
  if ($safe.Length -gt 500) { $safe = $safe.Substring(0, 500) }
  [Console]::Out.WriteLine("{`"permission`":`"deny`",`"user_message`":`"$safe`"}")
  exit 0
}

function Get-BashExe {
  if ($env:SWF_BASH) { return $env:SWF_BASH }
  $candidates = @(
    (Join-Path ${env:ProgramFiles} 'Git\bin\bash.exe'),
    (Join-Path ${env:ProgramFiles} 'Git\usr\bin\bash.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Git\bin\bash.exe')
  )
  foreach ($p in $candidates) {
    if ($p -and (Test-Path -LiteralPath $p)) { return $p }
  }
  $w = Get-Command bash -ErrorAction SilentlyContinue
  if ($w) { return $w.Source }
  return $null
}

function Test-KitMaintenanceAllowed([string]$Command) {
  if ([string]::IsNullOrWhiteSpace($Command)) { return $true }
  $patterns = @(
    'update\.ps1',
    'install\.ps1',
    'swf-windows\.ps1',
    'sync-adapters\.mjs',
    'SWF-Instalar\.cmd',
    'SWF-Actualizar\.cmd',
    'update\.sh',
    'install\.sh'
  )
  foreach ($p in $patterns) {
    if ($Command -match $p) { return $true }
  }
  if ($Command -match 'github\.com[/:].*swf-asistente.*(ls-remote|fetch|pull|clone)') { return $true }
  if ($Command -match 'git.*ls-remote.*swf-asistente') { return $true }
  if ($Command -match '\.swf[\\/]kit' -and $Command -match '\bgit\b') { return $true }
  return $false
}

function Resolve-GuardPath([string]$Cwd) {
  $guard = Join-Path $Cwd '.cursor\swf-scripts\guard.sh'
  if (Test-Path -LiteralPath $guard) { return $guard }
  if ($env:SWF_ROOT) {
    $alt = Join-Path $env:SWF_ROOT 'scripts\guard.sh'
    if (Test-Path -LiteralPath $alt) { return $alt }
  }
  $rootFile = Join-Path $Cwd '.swf\root'
  if (Test-Path -LiteralPath $rootFile) {
    $kitCore = (Get-Content -Raw -LiteralPath $rootFile).Trim()
    $alt = Join-Path $kitCore 'scripts\guard.sh'
    if (Test-Path -LiteralPath $alt) { return $alt }
  }
  return $null
}

try {
  $raw = [Console]::In.ReadToEnd()
  $cmd = $null
  $cwd = $null
  if ($raw) {
    try {
      $json = $raw | ConvertFrom-Json
      if ($json.command) { $cmd = [string]$json.command }
      if ($json.cwd) { $cwd = [string]$json.cwd }
    }
    catch {
      if ($raw -match '"command"\s*:\s*"([^"]*)"') { $cmd = $Matches[1] }
      if ($raw -match '"cwd"\s*:\s*"([^"]*)"') { $cwd = $Matches[1] }
    }
  }
  if (-not $cwd) { $cwd = (Get-Location).Path }

  if (Test-KitMaintenanceAllowed $cmd) { Emit-Allow }

  $guard = Resolve-GuardPath $cwd
  if (-not $guard) { Emit-Allow }
  if ([string]::IsNullOrWhiteSpace($cmd)) { Emit-Allow }
  if ($cmd -notmatch 'git(\s+|.*\s+)(commit|push)') { Emit-Allow }

  $bash = Get-BashExe
  if (-not $bash) {
    Emit-Deny 'No encontré bash para validar commit/push. Instalá Git for Windows o permití el comando con SWF-Actualizar.cmd.'
  }

  $payload = '{"cwd":"' + ($cwd -replace '\\', '\\\\' -replace '"', '\"') + '","tool_input":{"command":"' + ($cmd -replace '\\', '\\\\' -replace '"', '\"') + '"}}'

  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $bash
  $psi.Arguments = "`"$($guard -replace '"','\"')`""
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $proc = [System.Diagnostics.Process]::Start($psi)
  $proc.StandardInput.Write($payload)
  $proc.StandardInput.Close()
  $stdout = $proc.StandardOutput.ReadToEnd()
  $stderr = $proc.StandardError.ReadToEnd()
  $proc.WaitForExit()
  if ($proc.ExitCode -eq 0) { Emit-Allow }
  $err = $stderr.Trim()
  if (-not $err -and $stdout.Trim()) { $err = $stdout.Trim() }
  Emit-Deny $err
}
catch {
  Emit-Deny $_.Exception.Message
}