@echo off
title Coupang keys for Fashion Studio
set "DIR=%USERPROFILE%\iopaint"
if not exist "%DIR%\channel_helper.py" (
  echo The channel helper is not installed. Run install-iopaint.bat again first.
  pause
  exit /b 1
)
"%DIR%\venv\Scripts\python.exe" "%DIR%\channel_helper.py" setup-coupang
pause
