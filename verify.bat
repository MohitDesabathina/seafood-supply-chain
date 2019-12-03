@echo off
setlocal
cd /d "%~dp0"
if not exist ".tools\node-v24.22.3-win-x64\node.exe" exit /b 1
set "PATH=%CD%\.tools\node-v24.22.3-win-x64;%PATH%"
set "npm_config_cache=%CD%\.tools\npm"
set "npm_config_offline=true"
if not "%~1"=="" if /i not "%~1"=="fast" if /i not "%~1"=="lite" if /i not "%~1"=="full" exit /b 2
node scripts/build.mjs || exit /b 1
call npm.cmd test || exit /b 1
if /i "%~1"=="fast" exit /b 0
if "%~1"=="" exit /b 0
node scripts/recovery.cjs || exit /b 1
node scripts/browser.mjs || exit /b 1
if /i "%~1"=="lite" exit /b 0
node scripts/network.cjs
exit /b %ERRORLEVEL%
