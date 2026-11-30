@echo off
title PC Assembly Puzzle - 3D PC Building Simulator
color 0B
echo.
echo   =============================================
echo       PC ASSEMBLY PUZZLE
echo       Interactive 3D PC Building Simulator
echo   =============================================
echo.
echo   Starting game server...
echo   Your browser will open automatically.
echo.
echo   DO NOT close this window while playing!
echo   Press Ctrl+C to stop.
echo.

:: Run the PowerShell launcher script
powershell -ExecutionPolicy Bypass -File "%~dp0run.ps1"

:: If PowerShell fails, show error
if %ERRORLEVEL% neq 0 (
    echo.
    echo   ERROR: Could not start the server.
    echo   Make sure PowerShell is available on your system.
    echo.
    pause
)
