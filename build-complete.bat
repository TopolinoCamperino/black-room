@echo off
setlocal enabledelayedexpansion

:: CRITICAL: Change to script directory first
cd /d "%~dp0"
echo Current directory: %CD%

echo ========================================
echo    MovieTracker - Complete Build
echo ========================================
echo.

:: Check if we're in the right directory
if not exist "package.json" (
    echo ❌ ERROR: package.json not found in current directory
    echo Current directory: %CD%
    echo Please run this script from the MovieTracker project folder
    pause
    exit /b 1
)

:: Check prerequisites
echo [0/7] Checking prerequisites...
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ ERROR: Node.js not found. Please install Node.js first.
    echo Download from: https://nodejs.org/
    pause
    exit /b 1
)

npm --version >nul 2>&1
if errorlevel 1 (
    echo ❌ ERROR: npm not found.
    pause
    exit /b 1
)

echo ✅ Node.js and npm are installed
echo ✅ Project directory confirmed: %CD%

:: Clean previous build
echo.
echo [1/7] Cleaning previous build...
if exist "dist" (
    echo Removing dist folder...
    rmdir /s /q "dist" 2>nul
)

:: Fix icon issue
echo.
echo [2/7] Checking icon file...
if not exist "src\assets\icons\app-icon.ico" (
    if exist "src\assets\icons\app-icon.png" (
        echo Converting PNG to ICO...
        echo Note: Using PNG file, ICO conversion would need additional tools
    ) else (
        echo Warning: Icon file not found
    )
)

:: Clean and install dependencies
echo.
echo [3/7] Installing dependencies...
echo This may take several minutes...
npm ci --prefer-offline --no-audit

if errorlevel 1 (
    echo ❌ npm ci failed, trying npm install...
    npm install --prefer-offline --no-audit
    if errorlevel 1 (
        echo ❌ ERROR: Failed to install dependencies
        pause
        exit /b 1
    )
)

echo ✅ Dependencies installed successfully

:: Build both versions
echo.
echo [4/7] Building NSIS installer...
echo This may take 5-10 minutes...
npx electron-builder --win --x64 --publish=never

if errorlevel 1 (
    echo ❌ ERROR: NSIS build failed
    set BUILD_FAILED=1
) else (
    echo ✅ NSIS installer built successfully
    set BUILD_FAILED=0
)

echo.
echo [5/7] Building portable version...
echo This may take 5-10 minutes...
npx electron-builder --win --x64 --dir

if errorlevel 1 (
    echo ❌ ERROR: Portable build failed
    set BUILD_FAILED=1
) else (
    echo ✅ Portable version built successfully
    echo Moving portable version to dist\portable...
    if exist "dist\portable" (
        rmdir /s /q "dist\portable"
    )
    move "dist\win-unpacked" "dist\portable"
    if errorlevel 1 (
        echo ⚠️  Warning: Failed to move portable version
    ) else (
        echo ✅ Portable version moved to dist\portable
    )
)

:: Check results
echo.
echo [6/7] Checking build results...
set NSIS_FOUND=0
set PORTABLE_FOUND=0

:: Check for NSIS installer
if exist "dist\MovieTracker Setup 1.0.0.exe" (
    set NSIS_FOUND=1
    echo ✅ NSIS Installer: dist\MovieTracker Setup 1.0.0.exe
    for %%I in ("dist\MovieTracker Setup 1.0.0.exe") do echo    Size: %%~zI bytes
)

:: Check for portable version
if exist "dist\portable\MovieTracker.exe" (
    set PORTABLE_FOUND=1
    echo ✅ Portable Version: dist\portable\MovieTracker.exe
    echo    Location: dist\portable\
) else if exist "dist\win-unpacked\MovieTracker.exe" (
    set PORTABLE_FOUND=1
    echo ✅ Portable Version: dist\win-unpacked\MovieTracker.exe
    echo    Location: dist\win-unpacked\ (fallback location)
)

:: Summary
echo.
echo [7/7] Build Summary:
echo ========================================
if !NSIS_FOUND! == 1 (
    echo ✅ NSIS Installer: SUCCESS
) else (
    echo ❌ NSIS Installer: FAILED
)

if !PORTABLE_FOUND! == 1 (
    echo ✅ Portable Version: SUCCESS
) else (
    echo ❌ Portable Version: FAILED
)

echo.
echo All files in dist folder:
if exist "dist" (
    dir "dist" /b
) else (
    echo No dist folder found
)

echo.
if !NSIS_FOUND! == 1 (
    echo 🎉 Ready to distribute: dist\MovieTracker Setup 1.0.0.exe
)
if !PORTABLE_FOUND! == 1 (
    if exist "dist\portable\MovieTracker.exe" (
        echo 🎉 Ready to run: dist\portable\MovieTracker.exe
    ) else (
        echo 🎉 Ready to run: dist\win-unpacked\MovieTracker.exe
    )
)

echo.
echo ========================================
echo Press any key to exit...
pause >nul