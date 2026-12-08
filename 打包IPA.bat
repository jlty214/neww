@echo off
setlocal
chcp 65001 >nul
title Portrait Notes - Build IPA
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build_ipa.ps1"
echo.
pause
endlocal
