# Manual verify gate (issue #10 criterion 2): saved flow survives dev server restart with Supabase.
# Run from gestor-app/ after .env.local is configured and migrations are applied.

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

$url = $env:NEXT_PUBLIC_SUPABASE_URL
if (-not $url) {
  Write-Host "SKIP: NEXT_PUBLIC_SUPABASE_URL is not set (memory mode — restart check not automated)."
  Write-Host "To verify persistence manually:"
  Write-Host "  1. copy .env.example .env.local and fill Supabase keys"
  Write-Host "  2. npx supabase db push"
  Write-Host "  3. npm run dev → save a named flow → stop dev → npm run dev → catalog lists the flow"
  exit 0
}

Write-Host "Supabase URL is set. Complete the manual restart check:"
Write-Host "  1. npm run dev"
Write-Host "  2. Create/rename a flow and Guardar"
Write-Host "  3. Stop the dev server (Ctrl+C), then npm run dev again"
Write-Host "  4. Confirm the flow name appears in the catalog"
Write-Host "Record the result in verify.md for issue #10."
exit 0