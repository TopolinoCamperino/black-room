const { app, BrowserWindow, Menu, shell, ipcMain, dialog, session } = require('electron');
const path = require('path');
const fs = require('fs');
const {
    identifyYouTubeEmbedRequest,
    isAllowedRendererUrl,
    normalizeRendererUrl,
    sanitizeDeepLinkParams,
    validateExternalUrl
} = require('./electron-security.js');

if (!app.isPackaged) {
    require('dotenv').config({ path: path.join(__dirname, '.env') });
}

class MovieTrackerApp {
    constructor() {
        this.mainWindow = null;
        this.isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
        this.rendererUrl = this.isDev ? normalizeRendererUrl(process.env.RENDERER_URL) : null;
        if (this.isDev && process.env.RENDERER_URL && !this.rendererUrl) {
            throw new Error('RENDERER_URL non sicuro: usare http://127.0.0.1:<porta>/');
        }

        // Set Supabase credentials for production build
        if (!this.isDev) {
            process.env.SUPABASE_URL = 'https://gzudeuyrcfjbuuzydfyj.supabase.co';
            process.env.SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd6dWRldXlyY2ZqYnV1enlkZnlqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTAxOTA3OTYsImV4cCI6MjA2NTc2Njc5Nn0.RIL0VUlEfOWRph3BmxLPOyg1oglZEf35a86g7SzpSHs';
            process.env.NODE_ENV = 'production';
        }

        ipcMain.handle('get-supabase-config', (event) => {
            this.assertTrustedSender(event);
            return {
                url: process.env.SUPABASE_URL,
                anonKey: process.env.SUPABASE_ANON_KEY
            };
        });
        ipcMain.handle('open-external', async (event, value) => {
            this.assertTrustedSender(event);
            const safeUrl = validateExternalUrl(value);
            if (!safeUrl) throw new Error('URL esterno non consentito');
            await shell.openExternal(safeUrl);
        });

        if (this.isDev) {
            console.log('=== MOVIETRACKER APP STARTING ===');
            console.log('Current directory:', process.cwd());
            console.log('App path:', app.getAppPath());
            console.log('Development mode:', this.isDev);
            console.log('App is packaged:', app.isPackaged);
        }

        this.init();
    }

    init() {
        // Make sure we're single instance
        const gotTheLock = app.requestSingleInstanceLock();

        if (!gotTheLock) {
            app.quit();
            return;
        }

        // Set as default protocol client (handle development vs production)
        if (this.isDev) {
            // In development, we need to set the executable path
            const electronPath = process.execPath;
            const mainPath = path.resolve(__dirname, 'electron-main.js');
            console.log('Registering protocol for development:');
            console.log('- Electron path:', electronPath);
            console.log('- Main script:', mainPath);

            const result = app.setAsDefaultProtocolClient('watchtracker', electronPath, [mainPath]);
            console.log('Protocol registration result:', result);

            // Verify registration
            const isRegistered = app.isDefaultProtocolClient('watchtracker');
            console.log('Is watchtracker protocol registered?', isRegistered);

        } else {
            // In production, just register the protocol
            const result = app.setAsDefaultProtocolClient('watchtracker');
            console.log('Protocol registration result:', result);

            // Verify registration
            const isRegistered = app.isDefaultProtocolClient('watchtracker');
            console.log('Is watchtracker protocol registered?', isRegistered);
        }

        // Check if we were opened via protocol link
        console.log('Process argv:', process.argv);
        if (process.argv.length >= 2) {
            const protocolUrl = process.argv.find(arg => arg.startsWith('watchtracker://'));
            if (protocolUrl) {
                this.pendingDeepLink = protocolUrl;
                console.log('App opened with a watchtracker deep link');
            }
        }

        // App event listeners
        app.whenReady().then(() => {
            this.configureSessionSecurity();
            return this.createWindow();
        });
        app.on('window-all-closed', () => this.onWindowsClosed());
        app.on('activate', () => this.onActivate());
        app.on('before-quit', async (event) => {
            event.preventDefault();
            await this.cleanup();
            app.exit();
        });

        // Handle deep links
        app.on('open-url', (event, url) => {
            event.preventDefault();
            this.handleDeepLink(url);
        });

        // Handle protocol on Windows (second-instance)
        app.on('second-instance', (_event, commandLine, _workingDirectory) => {
            // Someone tried to run a second instance, focus our window instead
            if (this.mainWindow) {
                if (this.mainWindow.isMinimized()) this.mainWindow.restore();
                this.mainWindow.focus();
            }

            // Handle deep link from command line
            const url = commandLine.find(arg => arg.startsWith('watchtracker://'));
            if (url) {
                this.handleDeepLink(url);
            }
        });

        // Security
        app.on('web-contents-created', (event, contents) => {
            this.setupSecurity(contents);
        });
    }

    rendererRoot() {
        return path.join(__dirname, 'renderer-dist');
    }

    isAllowedRendererUrl(url) {
        return isAllowedRendererUrl(url, {
            rendererUrl: this.rendererUrl,
            rendererRoot: this.rendererRoot()
        });
    }

    assertTrustedSender(event) {
        const senderUrl = event.senderFrame?.url || event.sender?.getURL?.() || '';
        if (
            !this.mainWindow ||
            event.sender !== this.mainWindow.webContents ||
            !this.isAllowedRendererUrl(senderUrl)
        ) throw new Error('Mittente IPC non autorizzato');
    }

    configureSessionSecurity() {
        session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => {
            callback(false);
        });
        session.defaultSession.setPermissionCheckHandler(() => false);
        session.defaultSession.webRequest.onBeforeSendHeaders({
            urls: [
                'https://*.youtube.com/embed/*',
                'https://youtube.com/embed/*',
                'https://*.youtube-nocookie.com/embed/*',
                'https://youtube-nocookie.com/embed/*'
            ]
        }, (details, callback) => {
            callback({
                requestHeaders: identifyYouTubeEmbedRequest(
                    details.url,
                    details.requestHeaders,
                    details.resourceType
                )
            });
        });
    }

    async createWindow() {
        // Get display information for optimal window sizing
        const { screen } = require('electron');
        const primaryDisplay = screen.getPrimaryDisplay();
        const { width: screenWidth, height: screenHeight } = primaryDisplay.workAreaSize;

        // Calculate optimal window size (80% of screen)
        const optimalWidth = Math.floor(screenWidth * 0.8);
        const optimalHeight = Math.floor(screenHeight * 0.8);

        // Determine minimum size based on screen resolution
        const minSize = this.getMinimumWindowSize(screenWidth, screenHeight);

        // Create the browser window with responsive settings
        this.mainWindow = new BrowserWindow({
            width: Math.max(optimalWidth, minSize.width),
            height: Math.max(optimalHeight, minSize.height),
            minWidth: minSize.width,
            minHeight: minSize.height,
            icon: path.join(__dirname, 'src/assets/icons/app-icon.png'),
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                webSecurity: true,
                sandbox: true,
                spellcheck: false,
                preload: path.join(__dirname, 'preload.js')
            },
            titleBarStyle: 'default',
            show: false,
            backgroundColor: '#1a1a2e',
            center: true,
            resizable: true
        });

        // Setup display management
        this.setupDisplayManagement();

        // Il renderer e autonomo: in sviluppo arriva da Vite, nel pacchetto
        // viene caricato direttamente dal filesystem.
        try {
            await this.loadApp();

            // Maximize and show window when everything is ready
            this.mainWindow.maximize();
            this.mainWindow.show();
            this.mainWindow.focus();

            if (this.isDev && process.env.OPEN_DEVTOOLS === 'true') {
                this.mainWindow.webContents.openDevTools();
            }

        } catch (error) {
            console.error('Failed to load renderer:', error);

            // Show error page
            const safeMessage = String(error?.message || 'Errore sconosciuto')
                .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
            const errorPage = `<html><body><h1>Black Room</h1><p>Impossibile caricare l'interfaccia:</p><pre>${safeMessage}</pre><p>Riavvia l'applicazione.</p></body></html>`;
            this.mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errorPage)}`);
            this.mainWindow.show();
        }

        // Setup event handlers
        this.mainWindow.webContents.on('did-finish-load', () => {
            console.log('🔄 Window finished loading');

            // Gestisci deep link pendente se presente
            if (this.pendingDeepLink) {
                console.log('🔗 Processing pending deep link');
                setTimeout(() => {
                    console.log('🚀 Sending pending deep link to renderer...');
                    this.handleDeepLink(this.pendingDeepLink);
                    this.pendingDeepLink = null;
                }, 2000); // Aspetta che l'app sia completamente caricata
            } else {
                console.log('ℹ️ No pending deep link to process');
            }

            // Also check for pending reset data
            if (this.pendingResetData) {
                console.log('🔐 Processing pending reset data keys:', Object.keys(this.pendingResetData));
                setTimeout(() => {
                    console.log('🚀 Sending pending reset data to renderer...');
                    this.handleResetPasswordLink(this.pendingResetData);
                    this.pendingResetData = null;
                }, 2000);
            }
        });

        this.mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
            console.error('Window failed to load:', errorCode, errorDescription);
        });

        this.mainWindow.on('closed', () => {
            this.mainWindow = null;
        });

        this.mainWindow.webContents.setWindowOpenHandler(({ url }) => {
            const safeUrl = validateExternalUrl(url);
            if (safeUrl) void shell.openExternal(safeUrl);
            return { action: 'deny' };
        });

        this.createMenu();
    }

    async loadApp() {
        if (this.rendererUrl) {
            console.log(`Loading Vite renderer: ${this.rendererUrl}`);
            let lastError;
            for (let attempt = 1; attempt <= 20; attempt++) {
                try {
                    await this.mainWindow.loadURL(this.rendererUrl);
                    return;
                } catch (error) {
                    lastError = error;
                    await new Promise(resolve => setTimeout(resolve, 250));
                }
            }
            throw lastError ?? new Error('Renderer Vite non raggiungibile');
        }

        const rendererPath = path.join(this.rendererRoot(), 'index.html');
        if (!fs.existsSync(rendererPath)) {
            throw new Error(`Renderer compilato non trovato: ${rendererPath}`);
        }
        console.log(`Loading packaged renderer: ${rendererPath}`);
        await this.mainWindow.loadFile(rendererPath);
    }

    createMenu() {
        const template = [
            {
                label: 'File',
                submenu: [
                    {
                        label: 'Quit',
                        accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
                        click: () => app.quit()
                    }
                ]
            },
            {
                label: 'View',
                submenu: [
                    { role: 'reload' },
                    { role: 'forceReload' },
                    { role: 'toggleDevTools' },
                    { type: 'separator' },
                    { role: 'resetZoom' },
                    { role: 'zoomIn' },
                    { role: 'zoomOut' },
                    { type: 'separator' },
                    { role: 'togglefullscreen' }
                ]
            },
            {
                label: 'Window',
                submenu: [
                    { role: 'minimize' },
                    { role: 'close' }
                ]
            },
            {
                label: 'Help',
                submenu: [
                    {
                        label: 'About Black Room',
                        click: () => this.showAbout()
                    }
                ]
            }
        ];

        const menu = Menu.buildFromTemplate(template);
        Menu.setApplicationMenu(menu);
    }

    setupSecurity(contents) {
        // Prevent navigation to external URLs
        contents.on('will-navigate', (event, url) => {
            if (!this.isAllowedRendererUrl(url)) event.preventDefault();
        });
    }

    showAbout() {
        dialog.showMessageBox(this.mainWindow, {
            type: 'info',
            title: 'About Black Room',
            message: 'Black Room v1.0.0',
            detail: 'Track and organize your movie collection.\n\nBuilt with Electron and Node.js.'
        });
    }

    async onWindowsClosed() {
        await this.cleanup();
        if (process.platform !== 'darwin') {
            app.quit();
        }
    }

    onActivate() {
        if (BrowserWindow.getAllWindows().length === 0) {
            this.createWindow();
        }
    }


    // Display management methods
    getMinimumWindowSize(screenWidth, _screenHeight) {
        // Define minimum sizes based on screen resolution
        if (screenWidth >= 3840) {
            return { width: 1920, height: 1080 }; // 4K
        } else if (screenWidth >= 2560) {
            return { width: 1440, height: 900 }; // Ultrawide
        } else if (screenWidth >= 1920) {
            return { width: 1280, height: 800 }; // Full HD
        } else if (screenWidth >= 1440) {
            return { width: 1024, height: 768 }; // Large
        } else if (screenWidth >= 1024) {
            return { width: 800, height: 600 }; // Desktop
        } else {
            return { width: 640, height: 480 }; // Small
        }
    }

    setupDisplayManagement() {
        const { screen } = require('electron');

        // Listen for display changes
        screen.on('display-added', (event, newDisplay) => {
            console.log('Display added:', newDisplay);
            this.handleDisplayChange();
        });

        screen.on('display-removed', (event, oldDisplay) => {
            console.log('Display removed:', oldDisplay);
            this.handleDisplayChange();
        });

        screen.on('display-metrics-changed', (event, display, changedMetrics) => {
            console.log('Display metrics changed:', display, changedMetrics);
            this.handleDisplayChange();
        });

        // Setup window event handlers
        this.setupWindowEventHandlers();
    }

    setupWindowEventHandlers() {
        if (!this.mainWindow) return;

        // Window resize handler
        this.mainWindow.on('resize', () => {
            const bounds = this.mainWindow.getBounds();
            this.mainWindow.webContents.send('window-state-changed', {
                bounds,
                isMaximized: this.mainWindow.isMaximized(),
                isFullscreen: this.mainWindow.isFullScreen()
            });
        });

        // Window move handler
        this.mainWindow.on('move', () => {
            const bounds = this.mainWindow.getBounds();
            this.mainWindow.webContents.send('window-state-changed', {
                bounds,
                isMaximized: this.mainWindow.isMaximized(),
                isFullscreen: this.mainWindow.isFullScreen()
            });
        });

        // Maximize/unmaximize handlers
        this.mainWindow.on('maximize', () => {
            this.mainWindow.webContents.send('window-state-changed', {
                bounds: this.mainWindow.getBounds(),
                isMaximized: true,
                isFullscreen: this.mainWindow.isFullScreen()
            });
        });

        this.mainWindow.on('unmaximize', () => {
            this.mainWindow.webContents.send('window-state-changed', {
                bounds: this.mainWindow.getBounds(),
                isMaximized: false,
                isFullscreen: this.mainWindow.isFullScreen()
            });
        });

        // Fullscreen handlers
        this.mainWindow.on('enter-full-screen', () => {
            this.mainWindow.webContents.send('window-state-changed', {
                bounds: this.mainWindow.getBounds(),
                isMaximized: this.mainWindow.isMaximized(),
                isFullscreen: true
            });
        });

        this.mainWindow.on('leave-full-screen', () => {
            this.mainWindow.webContents.send('window-state-changed', {
                bounds: this.mainWindow.getBounds(),
                isMaximized: this.mainWindow.isMaximized(),
                isFullscreen: false
            });
        });
    }

    handleDisplayChange() {
        // Notify renderer about display changes
        if (this.mainWindow) {
            const { screen } = require('electron');
            const allDisplays = screen.getAllDisplays();

            this.mainWindow.webContents.send('display-changed', allDisplays);
        }
    }

    handleDeepLink(url) {
        console.log('🔗 Deep link received');

        if (typeof url !== 'string' || url.length > 25_000 || !url.startsWith('watchtracker://')) {
            console.log('Invalid deep link format');
            return;
        }

        try {
            // Parse the URL
            const urlObj = new URL(url);
            if (urlObj.protocol !== 'watchtracker:') throw new Error('Protocollo deep link non valido');
            const path = urlObj.pathname;
            // Check for hash params (used by Supabase implicit flow)
            let hashParams = {};
            if (urlObj.hash && urlObj.hash.length > 1) {
                // Remove the leading '#'
                const hashStr = urlObj.hash.substring(1);
                hashParams = Object.fromEntries(new URLSearchParams(hashStr));
            }

            // Combine params, prioritizing hash params (standard for Supabase)
            const params = sanitizeDeepLinkParams({
                ...Object.fromEntries(urlObj.searchParams),
                ...hashParams
            });

            console.log('Deep link path:', path);
            // Don't log full params for security, but log keys
            console.log('Deep link param keys:', Object.keys(params));

            // Check for errors in the URL
            if (params.error) {
                console.error('Deep link contains error:', params.error, params.error_description);
                this.handleDeepLinkError(params);
                return;
            }

            // Handle different types of deep links
            if (path === '/reset-password') {
                this.handleResetPasswordLink(params);
            } else if (path === '/confirmed' || path === '/auth/confirmed' || path === '/auth/callback') {
                this.handleEmailConfirmationLink(params);
            } else {
                console.log('Unknown deep link path:', path);
            }
        } catch (error) {
            console.error('Error parsing deep link:', error);
        }
    }

    handleDeepLinkError(params) {
        console.log('🚨 Handling deep link error keys:', Object.keys(params));

        if (!this.mainWindow) {
            console.log('No main window available for error handling');
            return;
        }

        let errorMessage = 'Errore nel link ricevuto';

        if (params.error === 'access_denied') {
            if (params.error_code === 'otp_expired') {
                errorMessage = 'Il link è scaduto. Richiedi un nuovo link di reset password.';
            } else {
                errorMessage = 'Accesso negato. Il link potrebbe essere scaduto o non valido.';
            }
        }

        // Send error to renderer
        this.mainWindow.webContents.send('deep-link-error', {
            error: params.error,
            error_code: params.error_code,
            error_description: params.error_description,
            message: errorMessage
        });

        // Focus and show the window
        if (this.mainWindow.isMinimized()) {
            this.mainWindow.restore();
        }
        this.mainWindow.focus();
        this.mainWindow.show();
    }

    handleResetPasswordLink(params) {
        console.log('🔐 Handling reset password link');
        console.log('🔐 Available params:', Object.keys(params));

        if (!this.mainWindow) {
            console.log('❌ No main window available, storing reset data');
            this.pendingResetData = params;
            return;
        }

        // Check if webContents is ready
        if (!this.mainWindow.webContents) {
            console.log('❌ No webContents available');
            return;
        }

        console.log('🚀 Sending reset-password-received event to renderer...');

        // Send reset password data to renderer
        this.mainWindow.webContents.send('reset-password-received', params);

        console.log('✅ Event sent successfully');

        // Focus and show the window
        if (this.mainWindow.isMinimized()) {
            this.mainWindow.restore();
        }
        this.mainWindow.focus();
        this.mainWindow.show();

        console.log('🔐 Window focused and shown');
    }

    handleEmailConfirmationLink(params) {
        console.log('📧 Handling email confirmation link keys:', Object.keys(params));

        if (!this.mainWindow) {
            console.log('No main window available, storing confirmation data');
            this.pendingDeepLink = `watchtracker://auth/confirmed?${new URLSearchParams(params).toString()}`;
            return;
        }

        // Send confirmation data to renderer
        this.mainWindow.webContents.send('auth-confirmed', params);

        // Focus and show the window
        if (this.mainWindow.isMinimized()) {
            this.mainWindow.restore();
        }
        this.mainWindow.focus();
        this.mainWindow.show();
    }

    async cleanup() {
        console.log('Cleaning up...');
    }
}

// Create app instance
new MovieTrackerApp();
