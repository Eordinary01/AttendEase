# ==============================================================================
# AttendEase On-Premise Automated Enterprise Installer (Windows PowerShell)
# ==============================================================================
$ErrorActionPreference = "Stop"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "    AttendEase Academic ERP — Windows On-Premise Setup   " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Prerequisite checks
try {
    docker --version | Out-Null
    Write-Host "✅ Docker Engine detected." -ForegroundColor Green
} catch {
    Write-Error "❌ Docker is not installed or not running in PATH. Please start Docker Desktop and try again."
    exit 1
}

# 2. Environment file generation
$envPath = Join-Path $PSScriptRoot "..\.env"
if (-not (Test-Path $envPath)) {
    Write-Host "🔧 Generating production configuration in .env..." -ForegroundColor Yellow
    
    $jwtBytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($jwtBytes)
    $jwtSecret = [BitConverter]::ToString($jwtBytes) -replace '-'

    $sessBytes = New-Object byte[] 32
    $rng.GetBytes($sessBytes)
    $sessionSecret = [BitConverter]::ToString($sessBytes) -replace '-'

    $maintBytes = New-Object byte[] 16
    $rng.GetBytes($maintBytes)
    $maintToken = [BitConverter]::ToString($maintBytes) -replace '-'

    $envContent = @"
NODE_ENV=production
PORT=8011
JWT_SECRET=$jwtSecret
SESSION_SECRET=$sessionSecret
MAINTENANCE_ADMIN_TOKEN=$maintToken
REACT_APP_API_URL=/api
"@
    Set-Content -Path $envPath -Value $envContent
    Write-Host "✅ .env created with cryptographically secure random secrets." -ForegroundColor Green
} else {
    Write-Host "ℹ️ Existing .env found. Preserving current secrets." -ForegroundColor Gray
}

# 3. Build & Orchestrate Stack
Write-Host "🚀 Building and starting AttendEase Docker stack..." -ForegroundColor Cyan
docker compose up -d --build

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "🎉 AttendEase Enterprise On-Premise Installation Complete!" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "👉 Web Portal:         http://localhost" -ForegroundColor White
Write-Host "👉 Health Endpoint:    http://localhost/health" -ForegroundColor White
Write-Host "👉 Public Status Page: http://localhost/status" -ForegroundColor White
Write-Host ""
Write-Host "To monitor live logs, run:" -ForegroundColor Gray
Write-Host "   docker compose logs -f" -ForegroundColor Yellow
