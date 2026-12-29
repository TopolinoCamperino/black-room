@echo off
echo Registering watchtracker:// protocol...

:: Get current directory
set "CURRENT_DIR=%~dp0"
set "EXE_PATH=%CURRENT_DIR%movietracker.exe"

echo Current directory: %CURRENT_DIR%
echo Executable path: %EXE_PATH%

:: Check if executable exists
if not exist "%EXE_PATH%" (
    echo ❌ Error: movietracker.exe not found at %EXE_PATH%
    echo Please build the application first
    pause
    exit /b 1
)

:: Register the protocol
echo.
echo Registering protocol in registry...

reg add "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker" /ve /t REG_SZ /d "URL:WatchTracker Protocol" /f
reg add "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker" /v "URL Protocol" /t REG_SZ /d "" /f
reg add "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker\DefaultIcon" /ve /t REG_SZ /d "\"%EXE_PATH%\",0" /f
reg add "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker\shell" /f
reg add "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker\shell\open" /f
reg add "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker\shell\open\command" /ve /t REG_SZ /d "\"%EXE_PATH%\" \"%%1\"" /f

if %errorlevel% equ 0 (
    echo ✅ Protocol registered successfully
) else (
    echo ❌ Protocol registration failed
    pause
    exit /b 1
)

:: Verify registration
echo.
echo Verifying registration...
reg query "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker" /v "URL Protocol" >nul 2>&1
if %errorlevel% equ 0 (
    echo ✅ Protocol registration verified successfully
) else (
    echo ❌ Protocol registration verification failed
)

echo.
echo You can now test with:
echo start watchtracker://reset-password?access_token=test123^&type=recovery
pause