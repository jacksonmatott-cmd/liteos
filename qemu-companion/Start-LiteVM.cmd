@echo off
setlocal
pushd "%~dp0"
where.exe node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or newer, then run this launcher again.
  pause
  exit /b 1
)
if not exist "node_modules\@novnc\novnc\core\rfb.js" (
  call npm ci --omit=dev --ignore-scripts --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
if "%~1"=="" (
  node cli.mjs --tunnel --internet
) else if /I "%~x1"==".iso" (
  node cli.mjs --tunnel --internet --iso "%~f1"
) else (
  node cli.mjs %*
)
if errorlevel 1 pause
popd
