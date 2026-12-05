@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Создайте окружение по инструкции README.md.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -m scripts.run_local
if errorlevel 1 pause
