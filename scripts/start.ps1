# Build and start the workbench in production mode (single port 3020).
# Usage:  .\scripts\start.ps1            # build then start
#         .\scripts\start.ps1 -SkipBuild # start without rebuilding
#         .\scripts\start.ps1 -Install   # npm ci before building
param(
  [switch]$SkipBuild,
  [switch]$Install
)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

if ($Install) {
  npm ci
}
if (-not $SkipBuild) {
  npm run build
}

Write-Host "Starting Multi-Agent Workbench on http://127.0.0.1:3020 (token printed by the server)"
npm start
