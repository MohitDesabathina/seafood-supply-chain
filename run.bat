@echo off
setlocal
cd /d "%~dp0"
if not exist ".runtime\app.js" exit /b 1
".tools\node-v24.22.3-win-x64\node.exe" src/server.cjs
exit /b %ERRORLEVEL%
