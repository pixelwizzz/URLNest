<#
.SYNOPSIS
  Restores a PostgreSQL custom-format dump on Windows and flushes cached Redis short-link keys.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$DumpFile,
  [switch]$Yes
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
Push-Location $RootDir

try {
  if (-not (Test-Path $DumpFile)) {
    throw "Dump file '$DumpFile' does not exist."
  }

  if (-not $Yes) {
    $answer = Read-Host "This overwrites the live database using '$DumpFile'. Type 'yes' to continue"
    if ($answer -ne "yes") {
      Write-Host "Aborted."
      return
    }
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

  Write-Host "Stopping application container..."
  docker compose stop app
  if ($LASTEXITCODE -ne 0) { throw "Failed to stop app container." }

  $tmpInside = "/tmp/urlnest-restore.dump"
  docker compose cp $DumpFile "postgres:$tmpInside"
  if ($LASTEXITCODE -ne 0) { throw "Failed to copy dump file into postgres container." }

  Write-Host "Restoring PostgreSQL from $DumpFile..."
  docker compose exec -T postgres pg_restore -U $pgUser -d $pgDb --clean --if-exists --no-owner $tmpInside
  $restoreCode = $LASTEXITCODE
  docker compose exec -T postgres rm -f $tmpInside | Out-Null
  if ($restoreCode -ne 0) { throw "pg_restore failed." }

  Write-Host "Clearing cached short links in Redis..."
  docker compose exec -T redis sh -c "redis-cli --scan --pattern 'urlnest:url:*' | xargs -r redis-cli del" | Out-Null

  Write-Host "Starting application container..."
  docker compose start app
  if ($LASTEXITCODE -ne 0) { throw "Failed to start app container." }

  Write-Host "Restore complete."
} finally {
  Pop-Location
}
