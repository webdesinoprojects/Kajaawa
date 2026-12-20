# Daily backup of the website database (set up 19 Dec 2026, after the Neon free quota paused
# the database twice). Reads DIRECT_URL from .env.local, writes a pg_dump file to the backup
# folder, keeps the last 14 days and logs each run to backup.log in that folder.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\backup-db.ps1
#
# Restore a backup into an empty database:
#   pg_restore --no-owner --no-acl -d "<DIRECT_URL of the empty database>" <file>.dump
# (Neon needs PGSSLROOTCERT pointing at a PEM of trusted roots; this script writes one to
# roots.pem in the backup folder.)

$ErrorActionPreference = "Stop"
$Project = Split-Path -Parent $PSScriptRoot
$BackupDir = Join-Path $env:USERPROFILE "Documents\Kajaawa-backups"
$PgDump = "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe"
$KeepDays = 14
$Log = Join-Path $BackupDir "backup.log"

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

function Write-Log([string]$Text) {
  $line = "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Text
  Add-Content -Path $Log -Value $line -Encoding utf8
  Write-Output $line
}

try {
  $envFile = Join-Path $Project ".env.local"
  $line = Get-Content $envFile | Where-Object { $_ -match '^DIRECT_URL=' } | Select-Object -First 1
  if (-not $line) { throw "No DIRECT_URL line in $envFile" }
  $url = $line.Substring("DIRECT_URL=".Length).Trim().Trim('"')
  $dbHost = ([regex]::Match($url, '@([^/:?]+)')).Groups[1].Value

  # Neon checks the server certificate: give pg_dump the trusted roots Node ships with.
  $roots = Join-Path $BackupDir "roots.pem"
  & node -e "require('fs').writeFileSync(process.argv[1], require('tls').rootCertificates.join('\n'))" $roots
  if ($LASTEXITCODE -ne 0) { throw "Could not write $roots (is Node installed?)" }
  $env:PGSSLROOTCERT = $roots

  $file = Join-Path $BackupDir ("kajaawa-{0}.dump" -f (Get-Date -Format "yyyy-MM-dd_HHmm"))
  & $PgDump --format=custom --no-owner --no-acl --file $file $url
  if ($LASTEXITCODE -ne 0) {
    if (Test-Path $file) { Remove-Item $file -Force }
    throw "pg_dump failed with exit code $LASTEXITCODE"
  }
  $kb = [math]::Round((Get-Item $file).Length / 1KB)
  Write-Log "OK  $file  ($kb KB, from $dbHost)"

  # Keep the last $KeepDays days; never delete the newest file.
  $old = Get-ChildItem $BackupDir -Filter "kajaawa-*.dump" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$KeepDays) -and $_.FullName -ne $file }
  foreach ($o in $old) { Remove-Item $o.FullName -Force; Write-Log "removed old backup $($o.Name)" }
} catch {
  Write-Log "FAILED  $($_.Exception.Message)"
  exit 1
}
