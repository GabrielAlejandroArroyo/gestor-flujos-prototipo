@echo off
REM Cursor beforeShellExecution en Windows — delega en PowerShell (siempre JSON en stdout).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0shell-guard.ps1"
exit /b %ERRORLEVEL%