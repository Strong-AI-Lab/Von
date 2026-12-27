@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "NoDefaultCurrentDirectoryInExePath=1"
set "COMPOSE_ENV_FILES="
set "COMPOSE_DISABLE_ENV_FILE=1"
set "COMPOSE_FILE="
set "COMPOSE_PROJECT_NAME="
set "project=von-local"
set "port=5172"
set "cpu="
set "image="
if /i "%~1"=="stop" goto check
if /i "%~1"=="status" goto check
if /i "%~1"=="rebuild" goto check
if /i "%~1"=="start" goto check
if not "%~1"=="" goto usage
:check
echo Checking Docker Desktop for Von...
docker.exe compose version >nul 2>&1 || goto docker
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -Command ^
  "$ErrorActionPreference='Stop'; $endpoint=docker.exe context inspect --format '{{.Endpoints.docker.Host}}';" ^
  "if ($LASTEXITCODE -or !$endpoint) {exit 1}; if (!$env:DOCKER_CONTEXT -and $env:DOCKER_HOST) {$endpoint=$env:DOCKER_HOST};" ^
  "if ($endpoint -notin @('npipe:////./pipe/dockerDesktopLinuxEngine','npipe:////./pipe/docker_engine')) {Write-Host 'Select a local Docker Desktop context. Remote engines cannot host this library.'; exit 1};" ^
  "$engine=docker.exe info --format '{{.OSType}} {{.ServerVersion}} {{.Architecture}}';" ^
  "if ($LASTEXITCODE -or $engine -notmatch '^linux ([0-9]+)\.[^ ]+ (\S+)$' -or [int]$Matches[1] -lt 28) {exit 1};" ^
  "if ($env:cpu -and ($Matches[2] -notmatch $env:cpu)) {Write-Host 'Wrong download for this processor. Choose x64 for Intel or AMD, ARM64 for Windows on Arm.'; exit 1}; exit 0"
if errorlevel 1 goto docker
if /i "%~1"=="stop" goto stop
if /i "%~1"=="status" goto status
echo Your private library uses Docker volume %project%_local-data.
echo The first start needs the internet and several GB of free disk space.
if /i "%~1"=="rebuild" goto build
if not defined image set "image=%project%-home"
docker.exe image inspect "%image%" >nul 2>&1 && goto start
:build
call :compose build home || goto problem
:start
call :compose up -d --wait --no-build --pull never home || goto problem
call :compose exec home /app/.venv/bin/python -m scripts.local_home.owner
if errorlevel 1 goto problem
echo Open http://127.0.0.1:%port%/local/login
start "" "http://127.0.0.1:%port%/local/login"
goto ok
:stop
call :compose stop home || goto problem
goto ok
:status
call :compose ps -a || goto problem
goto ok
:compose
docker.exe compose -p "%project%" --env-file local.empty.env -f compose.local.yaml %*
exit /b %errorlevel%
:damaged
echo The downloaded files are missing or damaged. Extract the ZIP again.
goto fail
:docker
echo Open Docker Desktop and wait for Linux containers to be ready.
echo Use Docker Engine 28 or newer with Compose. See https://docs.docker.com/desktop/setup/install/windows-install/
goto fail
:problem
echo Check the message above, disk space, port %port% and Docker Desktop.
echo Keep your Docker volume. Run this launcher again to retry.
goto fail
:usage
echo Usage: local.cmd [start^|status^|stop^|rebuild]
:fail
if "%~1"=="" pause
popd
exit /b 1
:ok
popd
exit /b 0
