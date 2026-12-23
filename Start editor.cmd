@echo off
rem Starts Kongrade Editor: double-click this file.
rem It compiles the window code (a few seconds), then opens the editor and closes this console.
rem Everything it does is written to "start-editor.log", next to this file, to understand a problem.
cd /d "%~dp0"
set LOG=%~dp0start-editor.log
echo Start: %DATE% %TIME% > "%LOG%"
where npm >> "%LOG%" 2>&1 || (echo npm was not found: install Node.js 24 or newer. >> "%LOG%" & goto failed)
if not exist "node_modules\electron\dist\electron.exe" (
  echo Installing the dependencies, once...
  call npm install >> "%LOG%" 2>&1 || goto failed
)
echo Preparing the editor...
call npm run build >> "%LOG%" 2>&1 || goto failed
start "" "node_modules\electron\dist\electron.exe" . %*
echo Editor started. >> "%LOG%"
exit /b 0

:failed
type "%LOG%"
echo.
echo The editor could not start. The messages above are also in start-editor.log.
pause
exit /b 1
