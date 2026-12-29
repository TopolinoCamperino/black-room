@echo off
setlocal enabledelayedexpansion

:: CRITICAL: Change to script directory first
cd /d "%~dp0"
echo Current directory: %CD%

echo ========================================
echo    MovieTracker - Portable Build Only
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
echo [0/4] Checking prerequisites...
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

:: Clean previous portable build
echo.
echo [1/4] Cleaning previous portable build...
if exist "dist\portable" (
    echo Removing existing portable folder...
    rmdir /s /q "dist\portable" 2>nul
    if exist "dist\portable" (
        echo ⚠️  Warning: Could not remove existing portable folder completely
        echo Attempting to clean contents...
        del /q /s "dist\portable\*" 2>nul
    ) else (
        echo ✅ Existing portable folder removed
    )
) else (
    echo ✅ No existing portable folder found
)

:: Clean electron-builder cache for portable build
if exist "dist\win-unpacked" (
    echo Removing temporary build folder...
    rmdir /s /q "dist\win-unpacked" 2>nul
)

:: Install/update dependencies
echo.
echo [2/4] Installing/updating dependencies...
echo This may take a few minutes...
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

echo ✅ Dependencies installed/updated successfully

:: Build portable version only
echo.
echo [3/4] Building portable version...
echo This may take 5-10 minutes...
npx electron-builder --win --x64 --dir

if errorlevel 1 (
    echo ❌ ERROR: Portable build failed
    echo.
    echo Build failed. Please check the error messages above.
    pause
    exit /b 1
) else (
    echo ✅ Portable build completed successfully
)

:: Move to final location
echo.
echo [4/4] Moving to final location...
if exist "dist\win-unpacked" (
    echo Moving build to dist\portable...
    move "dist\win-unpacked" "dist\portable" >nul 2>&1
    if errorlevel 1 (
        echo ❌ ERROR: Failed to move portable build to final location
        echo The build is available at: dist\win-unpacked\
        pause
        exit /b 1
    ) else (
        echo ✅ Portable version moved to dist\portable
    )
) else (
    echo ❌ ERROR: Build output not found at dist\win-unpacked
    pause
    exit /b 1
)

:: Verify final result
echo.
echo ========================================
echo           Build Verification
echo ========================================
if exist "dist\portable\MovieTracker.exe" (
    echo ✅ SUCCESS: Portable build completed
    echo.
    echo 📂 Location: dist\portable\
    echo 🎯 Main executable: dist\portable\MovieTracker.exe
    
    :: Display folder contents
    echo.
    echo 📋 Portable folder contents:
    dir "dist\portable" /b
    
    :: Show file size
    echo.
    echo 📊 Main executable size:
    for %%I in ("dist\portable\MovieTracker.exe") do echo    Size: %%~zI bytes
    
    echo.
    echo 🎉 Ready to distribute: dist\portable\
    echo 🚀 You can now run: dist\portable\MovieTracker.exe
    
) else (
    echo ❌ ERROR: MovieTracker.exe not found in dist\portable
    echo.
    echo Please check the build output above for errors.
    
    :: Show what's actually in the portable folder
    if exist "dist\portable" (
        echo.
        echo Contents of dist\portable:
        dir "dist\portable" /b
    )
)

echo.
echo ========================================
echo Build process completed
echo ========================================
echo.
pause