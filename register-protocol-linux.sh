#!/bin/bash

# Script per registrare il protocollo watchtracker su Linux

APP_DIR="/mnt/f/vs code/movietrackerwin/movietracker"
ELECTRON_PATH="$APP_DIR/node_modules/.bin/electron"
MAIN_PATH="$APP_DIR/electron-main.js"

echo "Registering watchtracker protocol on Linux..."
echo "App directory: $APP_DIR"
echo "Electron path: $ELECTRON_PATH"
echo "Main script: $MAIN_PATH"

# Create desktop entry
DESKTOP_FILE="$HOME/.local/share/applications/watchtracker-protocol.desktop"
mkdir -p "$HOME/.local/share/applications"

cat > "$DESKTOP_FILE" << EOF
[Desktop Entry]
Type=Application
Name=WatchTracker Protocol Handler
Exec=$ELECTRON_PATH "$MAIN_PATH" %u
Icon=$APP_DIR/src/assets/icons/app-icon.png
NoDisplay=true
MimeType=x-scheme-handler/watchtracker;
EOF

# Register the protocol
xdg-mime default watchtracker-protocol.desktop x-scheme-handler/watchtracker

echo "Protocol registered successfully!"
echo "Desktop file created at: $DESKTOP_FILE"
echo "You can now test with: xdg-open 'watchtracker://reset-password?access_token=test123&type=recovery'"