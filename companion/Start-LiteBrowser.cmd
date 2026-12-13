@echo off
setlocal
pushd "%~dp0"
where.exe node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or newer and run this launcher again.
  pause
  exit /b 1
)
if not exist "node_modules\playwright-core\package.json" (
  call npm ci --omit=dev --ignore-scripts --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
if "%~1"=="" (
  node server.mjs --tunnel
) else (
  node server.mjs %*
)
if errorlevel 1 pause
popd
