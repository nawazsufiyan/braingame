@echo off
rem Double-click to run Virtual Gym locally. Requires Node.js 20+.
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies...
  call npm install
)
call npm run dev -- --open
pause
