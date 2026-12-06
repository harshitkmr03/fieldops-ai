<#
.SYNOPSIS
  Starts FieldOps AI locally in one command (no Docker or .env required).
.DESCRIPTION
  Starts the Spring Boot backend (H2 local database + fallback AI), optional Python AI
  microservice if available, and Vite React frontend, then opens http://localhost:5173.
#>

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$AiDir = Join-Path $Root "ai-service"
$FrontendDir = Join-Path $Root "frontend"

Write-Host "Starting FieldOps AI..." -ForegroundColor Cyan

# Auto-detect JDK 25 if JAVA_HOME is not set
if (-not $env:JAVA_HOME) {
  $jdk25 = Get-ChildItem (Join-Path $env:USERPROFILE ".jdk") -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match "25" } | Select-Object -First 1
  if ($jdk25) {
    $env:JAVA_HOME = $jdk25.FullName
    $env:Path = "$($jdk25.FullName)\bin;$env:Path"
  }
}

# Ensure frontend dependencies are installed
if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
  Write-Host "Installing frontend packages (first run)..." -ForegroundColor Yellow
  Push-Location $FrontendDir
  npm install
  Pop-Location
}

$procs = @()

try {
  Write-Host "1/3 Starting Spring Boot Backend on http://localhost:7070 ..." -ForegroundColor Cyan
  $backendProc = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", ".\mvnw.cmd spring-boot:run" `
    -WorkingDirectory $BackendDir `
    -PassThru -NoNewWindow
  $procs += $backendProc

  # Start Python AI service if uvicorn or local venv is available
  $venvPython = Join-Path $AiDir ".venv312\Scripts\python.exe"
  $uvicornCmd = Get-Command uvicorn -ErrorAction SilentlyContinue
  if (Test-Path $venvPython) {
    Write-Host "2/3 Starting Python AI Microservice on http://localhost:8000 ..." -ForegroundColor Cyan
    $aiProc = Start-Process -FilePath $venvPython `
      -ArgumentList "-m", "uvicorn", "app.main:app", "--port", "8000" `
      -WorkingDirectory $AiDir `
      -PassThru -NoNewWindow
    $procs += $aiProc
  } elseif ($uvicornCmd) {
    Write-Host "2/3 Starting Python AI Microservice on http://localhost:8000 ..." -ForegroundColor Cyan
    $aiProc = Start-Process -FilePath "uvicorn" `
      -ArgumentList "app.main:app", "--port", "8000" `
      -WorkingDirectory $AiDir `
      -PassThru -NoNewWindow
    $procs += $aiProc
  } else {
    Write-Host "2/3 Python uvicorn not found; using built-in backend fallback AI." -ForegroundColor DarkGray
  }

  Write-Host "3/3 Starting Frontend UI on http://localhost:5173 ..." -ForegroundColor Cyan
  $frontendProc = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c", "npm run dev" `
    -WorkingDirectory $FrontendDir `
    -PassThru -NoNewWindow
  $procs += $frontendProc

  Write-Host ""
  Write-Host "FieldOps AI is launching!" -ForegroundColor Green
  Write-Host "  Open in browser: http://localhost:5173" -ForegroundColor Green
  Write-Host "  Press Ctrl+C in this window to stop all services." -ForegroundColor Gray

  # Wait briefly and open browser
  Start-Sleep -Seconds 4
  Start-Process "http://localhost:5173"

  while ($true) {
    Start-Sleep -Seconds 2
    if ($backendProc.HasExited -or $frontendProc.HasExited) {
      break
    }
  }
} finally {
  Write-Host "`nStopping FieldOps AI services..." -ForegroundColor Yellow
  foreach ($p in $procs) {
    if ($p -and -not $p.HasExited) {
      Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
    }
  }
}
