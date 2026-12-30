<#
.SYNOPSIS
  Creates a binary-safe PostgreSQL custom-format backup on Windows into ./backups/.
#>
[CmdletBinding()]
param(
  [string]$OutFile = ""
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
Push-Location $RootDir

try {
  $backupDir = Join-Path $RootDir "backups"
  if (-not (Test-Path $backupDir)) {
    New-Item -ItemType Directory -Path $backupDir | Out-Null
  }

  if (-not $OutFile) {
    $stamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd-HHmmss")
    $OutFile = Join-Path $backupDir "urlnest-$stamp.dump"
  }

  $pgUser = "urlnest"
  $pgDb = "urlnest"
  $envPath = Join-Path $RootDir ".env"
  if (Test-Path $envPath) {
    $lines = Get-Content $envPath
    $u = $lines | Where-Object { $_ -match "^POSTGRES_USER=" } | Select-Object -Last 1
    $d = $lines | Where-Object { $_ -match "^POSTGRES_DB=" } | Select-Object -Last 1
    if ($u) { $pgUser = ($u -replace "^POSTGRES_USER=", "").Trim() }
    if ($d) { $pgDb = ($d -replace "^POSTGRES_DB=", "").Trim() }
  }

  # Write inside container /tmp and copy with docker compose cp so PowerShell does not corrupt binary data.
  $tmpInside = "/tmp/urlnest-backup.dump"
  docker compose exec -T postgres pg_dump -U $pgUser -Fc -f $tmpInside $pgDb
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed." }

  docker compose cp "postgres:$tmpInside" $OutFile
  if ($LASTEXITCODE -ne 0) { throw "docker compose cp failed." }

  docker compose exec -T postgres rm -f $tmpInside | Out-Null
  Write-Host "Backup written to $OutFile"
  Write-Host "Reminder: back up .env separately so VISITOR_HASH_SECRET is preserved."
} finally {
  Pop-Location
}
