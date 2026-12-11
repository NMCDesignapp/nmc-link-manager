@echo off
setlocal
cd /d "%~dp0.."
if "%~1"=="" (
  echo Cach dung:
  echo   scripts\SWITCH-RENDER-DOMAIN.cmd https://ten-moi.onrender.com
  echo   scripts\SWITCH-RENDER-DOMAIN.cmd https://ten-moi.onrender.com --apply
  echo   scripts\SWITCH-RENDER-DOMAIN.cmd https://ten-moi.onrender.com --apply --vercel
  exit /b 2
)
set "URL=%~1"
if /I "%~2"=="--apply" goto APPLY
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0SWITCH-RENDER-DOMAIN.ps1" -NewRenderUrl "%URL%"
exit /b %ERRORLEVEL%
:APPLY
if /I "%~3"=="--vercel" goto APPLY_VERCEL
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0SWITCH-RENDER-DOMAIN.ps1" -NewRenderUrl "%URL%" -Apply
exit /b %ERRORLEVEL%
:APPLY_VERCEL
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0SWITCH-RENDER-DOMAIN.ps1" -NewRenderUrl "%URL%" -Apply -UpdateVercelRedirect -DeployVercel
exit /b %ERRORLEVEL%
