@echo off
setlocal
set "HOST=127.0.0.1"
if /i "%~1"=="phone" set "HOST=0.0.0.0"
cd /d "%~dp0backend"
if exist ".venv\Scripts\python.exe" goto install

set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY where python >nul 2>nul && set "PY=python"
if not defined PY (
  echo Python was not found. Install Python 3.11 or newer from https://www.python.org/downloads/
  echo and tick "Add python.exe to PATH" during the installation.
  pause
  exit /b 1
)
%PY% -c "import sys; sys.exit(sys.version_info < (3, 11))"
if errorlevel 1 (
  echo FAID AI needs Python 3.11 or newer.
  pause
  exit /b 1
)
echo Creating the Python environment...
%PY% -m venv .venv
if errorlevel 1 goto failed

:install
if exist ".venv\installed.txt" goto run
echo Installing the packages. This happens only once.
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
echo ok> ".venv\installed.txt"

:run
echo.
echo FAID AI Materials opens at http://127.0.0.1:8020
if /i not "%~1"=="phone" goto open
echo.
echo ON YOUR PHONE, on the same Wi-Fi, open http://ADDRESS:8020
echo ADDRESS is one of these:
ipconfig | findstr /c:"IPv4"
echo If Windows asks, allow access on private networks. There is no login, so use a Wi-Fi you trust.
echo.
:open
echo The first start loads the demo data. Keep this window open. Press Ctrl+C to stop.
echo.
start "" /b cmd /c "timeout /t 6 /nobreak >nul & start http://127.0.0.1:8020"
".venv\Scripts\python.exe" -m uvicorn app.main:app --host %HOST% --port 8020
pause
exit /b 0

:failed
echo Something went wrong. Read the messages above.
pause
exit /b 1
