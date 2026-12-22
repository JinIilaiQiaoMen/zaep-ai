@echo off
REM ==========================================
REM Deployment Script - Windows
REM ==========================================

setlocal enabledelayedexpansion

if "%1"=="" goto help

REM Check if Docker is installed
:check_docker
echo [INFO] Checking Docker installation...
docker --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker not installed, please install Docker Desktop first
    exit /b 1
)
echo [INFO] Docker is installed
goto :eof

REM Check .env file
:check_env_file
echo [INFO] Checking environment variable file...
if not exist .env (
    echo [WARN] .env file does not exist, copying from .env.example...
    copy .env.example .env
    echo [INFO] Please edit .env file and fill in correct configuration values
    exit /b 0
)
echo [INFO] .env file exists
goto :eof

REM Create necessary directories
:create_directories
echo [INFO] Creating necessary directories...
if not exist logs mkdir logs
if not exist uploads mkdir uploads
if not exist nginx\ssl mkdir nginx\ssl
echo [INFO] Directories created
goto :eof

REM Build Docker images
:build_docker
echo [INFO] Building Docker images...
docker-compose build --no-cache
if errorlevel 1 (
    echo [ERROR] Docker image build failed
    exit /b 1
)
echo [INFO] Docker images built
goto :eof

REM Start services
:start_services
echo [INFO] Starting services...
docker-compose up -d
if errorlevel 1 (
    echo [ERROR] Service start failed
    exit /b 1
)
echo [INFO] Services started
goto :eof

REM Stop services
:stop_services
echo [INFO] Stopping services...
docker-compose down
echo [INFO] Services stopped
goto :eof

REM Restart services
:restart_services
echo [INFO] Restarting services...
docker-compose restart
echo [INFO] Services restarted
goto :eof

REM View logs
:view_logs
echo [INFO] Viewing service logs...
docker-compose logs -f
goto :eof

REM Cleanup resources
:cleanup
echo [INFO] Cleaning up unused Docker resources...
docker system prune -f
echo [INFO] Cleanup complete
goto :eof

REM Show help
:help
echo Usage: deploy.bat [command]
echo.
echo Available commands:
echo   install     - First-time installation and deployment
echo   start       - Start services
echo   stop        - Stop services
echo   restart     - Restart services
echo   logs        - View logs
echo   build       - Rebuild images
echo   cleanup     - Clean Docker resources
echo   help        - Show this help information
goto :eof

REM Main function
if "%1"=="install" (
    call :check_docker
    call :check_env_file
    call :create_directories
    call :build_docker
    call :start_services
    echo [INFO] Deployment complete! Visit http://localhost:5000
) else if "%1"=="start" (
    call :check_docker
    call :start_services
) else if "%1"=="stop" (
    call :check_docker
    call :stop_services
) else if "%1"=="restart" (
    call :check_docker
    call :restart_services
) else if "%1"=="logs" (
    call :check_docker
    call :view_logs
) else if "%1"=="build" (
    call :check_docker
    call :build_docker
) else if "%1"=="cleanup" (
    call :check_docker
    call :cleanup
) else if "%1"=="help" (
    call :help
) else (
    echo [ERROR] Unknown command: %1
    call :help
    exit /b 1
)

endlocal
