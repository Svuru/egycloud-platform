@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 LTS first. & pause & exit /b 1)
where npm >nul 2>nul || (echo npm is required. & pause & exit /b 1)
set WRANGLER_SEND_METRICS=false
call npm ci --no-fund --no-audit || goto failure
call npm test || goto failure
node smoke.mjs --free || goto failure
node launch-free.mjs || goto failure
pause
exit /b 0
:failure
echo Stopped. No automatic retry. Check the last message above.
pause
exit /b 1
