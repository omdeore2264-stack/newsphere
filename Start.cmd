@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    python -m venv .venv
    if errorlevel 1 goto fail
)
if not exist ".venv\newsphere-ready" (
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt
    if errorlevel 1 goto fail
    echo ready > ".venv\newsphere-ready"
)
".venv\Scripts\python.exe" run_local.py
if errorlevel 1 goto fail
exit /b 0
:fail
echo Check the error above. Use Python 3.12 and close other servers on ports 5500 and 8000.
pause
exit /b 1
