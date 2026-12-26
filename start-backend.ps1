# Need It - Backend Startup Script
param(
    [switch]$UseLocalPostgres
)

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  Starting Need It Backend (Django REST API)" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

$BackendDir = Join-Path $PSScriptRoot "backend"
$PythonExe = Join-Path $BackendDir ".venv\Scripts\python.exe"
$ComposeFile = Join-Path $BackendDir "docker-compose.postgres.local.yml"

if ($UseLocalPostgres -and -not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker is required for -UseLocalPostgres. Install and start Docker Desktop first."
}

if (-not (Test-Path $PythonExe)) {
    throw "Virtual environment not found at $PythonExe. Create it using docs/local-development.md."
}

Push-Location $BackendDir
$DatabaseEnvironment = @{}
$PreviousEnvironment = @{}
try {
    if ($UseLocalPostgres) {
        Write-Host "Starting isolated local PostgreSQL..." -ForegroundColor Yellow
        & docker compose -f $ComposeFile up -d postgres
        if ($LASTEXITCODE -ne 0) {
            throw "Could not start local PostgreSQL from $ComposeFile."
        }

        $DatabaseReady = $false
        for ($Attempt = 0; $Attempt -lt 30; $Attempt++) {
            & docker compose -f $ComposeFile exec -T postgres pg_isready -U needit -d needit *> $null
            if ($LASTEXITCODE -eq 0) {
                $DatabaseReady = $true
                break
            }
            Start-Sleep -Seconds 2
        }
        if (-not $DatabaseReady) {
            throw "Local PostgreSQL did not become ready within 60 seconds."
        }

        $DatabaseEnvironment = @{
            DJANGO_DEBUG = "true"
            POSTGRES_HOST = "127.0.0.1"
            POSTGRES_PORT = "5432"
            POSTGRES_DB = "needit"
            POSTGRES_USER = "needit"
            POSTGRES_PASSWORD = "needit"
            POSTGRES_SSLMODE = "disable"
        }
        foreach ($Name in $DatabaseEnvironment.Keys) {
            $PreviousEnvironment[$Name] = [Environment]::GetEnvironmentVariable($Name, "Process")
            [Environment]::SetEnvironmentVariable($Name, $DatabaseEnvironment[$Name], "Process")
        }
    } else {
        $ConfiguredPostgresHost = $env:POSTGRES_HOST
        $EnvFile = Join-Path $BackendDir ".env"
        if (-not $ConfiguredPostgresHost -and (Test-Path $EnvFile)) {
            foreach ($Line in Get-Content $EnvFile) {
                if ($Line -match '^\s*POSTGRES_HOST\s*=(.*)$') {
                    $ConfiguredPostgresHost = $Matches[1].Trim()
                    break
                }
            }
        }
        if ($ConfiguredPostgresHost -and $ConfiguredPostgresHost -notin @("localhost", "127.0.0.1", "::1")) {
            throw "Refusing to run migrations against remote database '$ConfiguredPostgresHost'. Use local SQLite or -UseLocalPostgres."
        }
    }

    Write-Host "Checking migrations..." -ForegroundColor Yellow
    & $PythonExe manage.py migrate --no-input
    if ($LASTEXITCODE -ne 0) {
        throw "Database migrations failed; Django server was not started."
    }

    Write-Host "Starting Django API server on http://0.0.0.0:8000 ..." -ForegroundColor Green
    Write-Host "Accessible locally via http://127.0.0.1:8000" -ForegroundColor Gray
    Write-Host "Press Ctrl+C to stop." -ForegroundColor Gray
    & $PythonExe manage.py runserver 0.0.0.0:8000
} finally {
    foreach ($Name in $PreviousEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($Name, $PreviousEnvironment[$Name], "Process")
    }
    Pop-Location
}
