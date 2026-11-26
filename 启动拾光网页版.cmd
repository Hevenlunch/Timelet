@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found on PATH.
  pause
  exit /b 1
)
node web\serve.mjs --open
if errorlevel 1 pause
