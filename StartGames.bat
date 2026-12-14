@echo off
rem Starts a local web server in this folder and opens the games menu.
cd /d "%~dp0"
set PORT=8041

where python >nul 2>nul
if errorlevel 1 (
  echo Python was not found. Install it from https://www.python.org and try again.
  pause
  exit /b 1
)

echo Kids Learning Games are running at http://localhost:%PORT%/index.html
echo Keep this window open while playing. Close it (or press Ctrl+C) to stop.
rem Wait 1 second in the background (so the server below has time to start), then open the page.
start "" /b cmd /c "timeout /t 1 /nobreak >nul & start http://localhost:%PORT%/index.html"
python -m http.server %PORT%
pause
