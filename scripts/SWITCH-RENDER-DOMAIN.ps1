param(
  [Parameter(Mandatory=$true)][string]$NewRenderUrl,
  [string]$OldRenderUrl = 'https://nmc-link-manager-singapore.onrender.com',
  [switch]$Apply,
  [switch]$UpdateVercelRedirect,
  [switch]$DeployVercel
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$new = $NewRenderUrl.Trim().TrimEnd('/')
$old = $OldRenderUrl.Trim().TrimEnd('/')

if ($new -notmatch '^https://[a-z0-9][a-z0-9.-]*\.onrender\.com$') { throw "NewRenderUrl must be an https://...onrender.com URL" }
if ($old -eq $new) { throw 'New domain must differ from old domain.' }

$relativeFiles = @(
  'src/app/kpi/page.tsx',
  'src/app/c/[id]/route.ts',
  'src/lib/contest-communication.ts',
  'scripts/verify-clb-sv-match.js',
  'scripts/migrate-posters-to-bytea.js',
  'scripts/compare-afyp.ts',
  'data-hub/RESTART-DATA-HUB.cmd',
  'data-hub/REPAIR-NMC-DATA-HUB.cmd',
  'data-hub/INSTALL-HIDDEN-DATA-HUB.cmd',
  'data-hub/INSTALL-DMS-BC02-APM01.ps1',
  'data-hub/data-hub.config.example.json',
  'README.md',
  'AGENTS.md',
  'docs/RENDER-MIGRATION-GUIDE.md',
  'docs/WORKLOG_CURRENT_PRODUCTION.md'
)
$files = @($relativeFiles | ForEach-Object { Join-Path $repo $_ } | Where-Object { Test-Path -LiteralPath $_ })
$dataHubCandidates = @(
  (Join-Path $repo 'data-hub/data-hub.config.json'),
  'C:\NMCDataHub\data-hub.config.json',
  'C:\NMC-DataHub\data-hub.config.json',
  'C:\NMC-Data\DataHub\data-hub.config.json'
)
$dataHubConfig = $dataHubCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if ($dataHubConfig) { $files += $dataHubConfig }

Write-Host "Old: $old"
Write-Host "New: $new"
Write-Host "Files checked: $($files.Count)"
if (-not $Apply) {
  Write-Host 'DRY RUN: no files changed. Add -Apply to execute.' -ForegroundColor Yellow
  foreach ($file in $files) {
    $text = Get-Content -LiteralPath $file -Raw
    if ($text.Contains($old)) { Write-Host "  will update: $file" }
  }
  exit 0
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $repo "backups\render-domain-switch-$stamp"
New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
foreach ($file in $files) {
  $text = Get-Content -LiteralPath $file -Raw
  if (-not $text.Contains($old)) { continue }
  if ($file.StartsWith($repo, [StringComparison]::OrdinalIgnoreCase)) {
    $relative = $file.Substring($repo.Length).TrimStart('\')
  } else {
    $relative = Join-Path 'external' ([IO.Path]::GetFileName($file))
  }
  $backup = Join-Path $backupRoot $relative
  New-Item -ItemType Directory -Path (Split-Path $backup) -Force | Out-Null
  Copy-Item -LiteralPath $file -Destination $backup -Force
  [IO.File]::WriteAllText($file, $text.Replace($old, $new), [Text.UTF8Encoding]::new($false))
  Write-Host "updated: $relative"
}

$remaining = @(
  Get-ChildItem -LiteralPath $repo -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch '\\node_modules\\|\\.git\\|\\backups\\' } |
    Select-String -SimpleMatch $old -List -ErrorAction SilentlyContinue |
    ForEach-Object { $_.Path }
)
if ($remaining.Count -gt 0) {
  Write-Host 'Warning: old URL remains in these files:' -ForegroundColor Yellow
  $remaining | Sort-Object -Unique | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
}

if ($UpdateVercelRedirect) {
  $vercelFile = Join-Path $repo 'vercel.json'
  $redirect = @{ redirects = @(@{ source = '/(.*)'; destination = "$new/`$1"; permanent = $true }) } | ConvertTo-Json -Depth 4
  if (Test-Path -LiteralPath $vercelFile) { Copy-Item -LiteralPath $vercelFile -Destination (Join-Path $backupRoot 'vercel.json') -Force }
  [IO.File]::WriteAllText($vercelFile, $redirect, [Text.UTF8Encoding]::new($false))
  Write-Host 'updated: vercel.json'
}

Write-Host "Backup: $backupRoot" -ForegroundColor Green
if ($dataHubConfig) { Write-Host "Data Hub config: $dataHubConfig" -ForegroundColor Green }
if ($DeployVercel) {
  if (-not (Get-Command vercel -ErrorAction SilentlyContinue)) { throw 'Không tìm thấy Vercel CLI. Cài/login Vercel rồi chạy lại -DeployVercel.' }
  & vercel deploy --prod --yes
}
Write-Host 'Done. Check git diff, Render env NEXT_PUBLIC_MAIN_APP_URL, and health/API before production.' -ForegroundColor Green
