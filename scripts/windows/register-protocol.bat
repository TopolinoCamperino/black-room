@echo off
echo Registering watchtracker protocol...

:: Project root, two levels above this script
for %%I in ("%~dp0..\..") do set "APP_DIR=%%~fI\"
set "ELECTRON_PATH=%APP_DIR%node_modules\.bin\electron.cmd"
set "MAIN_PATH=%APP_DIR%electron-main.js"

echo App directory: %APP_DIR%
echo Electron path: %ELECTRON_PATH%
echo Main script: %MAIN_PATH%

:: Register the protocol in Windows registry
reg add "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker" /ve /d "URL:WatchTracker Protocol" /f
reg add "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker" /v "URL Protocol" /d "" /f
reg add "HKEY_CURRENT_USER\SOFTWARE\Classes\watchtracker\shell\open\command" /ve /d "\"%ELECTRON_PATH%\" \"%MAIN_PATH%\" \"%%1\"" /f

echo Protocol registered successfully!
echo You can now test with: watchtracker://reset-password?test=true

pause