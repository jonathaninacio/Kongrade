@echo off
rem Starts Kongrade Patcher: double-click this file.
rem It compiles the window code (a few seconds), then opens the patcher and closes this console.
rem Everything it does is written to "start-patcher.log", next to this file, to understand a problem.
cd /d "%~dp0"
set LOG=%~dp0start-patcher.log
echo Start: %DATE% %TIME% > "%LOG%"
where npm >> "%LOG%" 2>&1 || (echo npm was not found: install Node.js 24 or newer. >> "%LOG%" & goto failed)
if not exist "node_modules\electron\dist\electron.exe" (
  echo Installing the dependencies, once...
  call npm install >> "%LOG%" 2>&1 || goto failed
)
echo Preparing the patcher...
call npm run build >> "%LOG%" 2>&1 || goto failed
start "" "node_modules\electron\dist\electron.exe" build\patcher\main.js %*
echo Patcher started. >> "%LOG%"
exit /b 0

:failed
type "%LOG%"
echo.
echo The patcher could not start. The messages above are also in start-patcher.log.
pause
exit /b 1
