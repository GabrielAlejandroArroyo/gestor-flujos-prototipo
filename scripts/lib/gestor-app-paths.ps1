# Rutas comunes gestor-app (dot-source desde scripts/gestor-*.ps1)

function Get-GestorRepoRoot {
  param([string]$StartDir)

  if (-not $StartDir) {
    $StartDir = $PSScriptRoot
  }
  $dir = $StartDir
  if ((Split-Path -Leaf $dir) -eq "lib") {
    $dir = Split-Path -Parent $dir
  }
  if ((Split-Path -Leaf $dir) -eq "scripts") {
    $dir = Split-Path -Parent $dir
  }
  return (Resolve-Path $dir).Path
}

function Get-GestorAppDir {
  param([string]$RepoRoot)
  if (-not $RepoRoot) {
    $RepoRoot = Get-GestorRepoRoot -StartDir $PSScriptRoot
  }
  return (Join-Path $RepoRoot "gestor-app")
}
