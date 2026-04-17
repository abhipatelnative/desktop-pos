const { app, BrowserWindow, Tray, Menu, shell, dialog, ipcMain } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

// Load process manager safely - if it fails, IPC handlers still register
let processManager = null;
try {
    processManager = require('./process-manager.cjs');
    console.log('✅ Process manager loaded successfully');
} catch (err) {
    console.error('❌ Failed to load process-manager:', err);
}

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const gotTheLock = isDev ? true : app.requestSingleInstanceLock();
const DESKTOP_MODE = isDev || app.isPackaged || process.env.DESKTOP_MODE === 'true' || process.argv.includes('--desktop-mode');

// --- IPC HANDLERS (registered immediately, before any async work) ---
console.log('🔗 Registering IPC Handlers...');

ipcMain.on('quit-app', () => {
    console.log('👋 App quit requested via IPC');
    app.isQuitting = true;
    app.quit();
});

ipcMain.handle('get-service-status', async () => {
    console.log('📡 IPC: get-service-status requested');
    if (!processManager || !processManager.checkHealth) {
        console.error('❌ processManager.checkHealth not available');
        return { backend: false, supabase: false, timestamp: new Date().toISOString(), error: 'Process manager not loaded' };
    }
    try {
        return await processManager.checkHealth();
    } catch (err) {
        console.error('❌ Health check failed:', err);
        return { backend: false, supabase: false, timestamp: new Date().toISOString(), error: err.message };
    }
});

ipcMain.handle('restart-services', async () => {
    console.log('🔄 IPC: restart-services requested');
    if (!processManager || !processManager.restartAll) {
        console.error('❌ processManager.restartAll not available');
        return { success: false, error: 'Process manager not loaded. Please restart the application.' };
    }
    try {
        await processManager.restartAll();
        return { success: true };
    } catch (error) {
        console.error('❌ Restart failed:', error);
        return { success: false, error: error.message };
    }
});

console.log('✅ IPC Handlers Registered');

// --- SINGLE INSTANCE LOCK ---
if (!gotTheLock) {
    console.log('⚠️ Another instance is already running. Quitting...');
    app.quit();
    return;
}
console.log('✅ Single instance lock acquired.');

let mainWindow = null;
let tray = null;
let servicesStarted = false;

/**
 * Start all backend services (Docker, Supabase, Backend)
 */
async function startServices() {
    if (servicesStarted) return;
    if (!processManager) {
        throw new Error('Process manager failed to load. Please reinstall the application.');
    }

    try {
        await processManager.startAll();
        servicesStarted = true;
    } catch (error) {
        console.error('Failed to start services:', error);
        dialog.showErrorBox(
            'Service Startup Failed',
            `Failed to start required services:\n\n${error.message}\n\n` +
            `Please ensure:\n` +
            `1. Docker Desktop is installed\n` +
            `2. Backend dependencies are installed (cd Backend && npm install)\n` +
            `3. No other services are using ports 3002, 5433, or 8000`
        );
        app.quit();
    }
}

function createWindow() {
    const rootPath = app.getAppPath();
    const iconPath = path.join(rootPath, 'public', 'favicon.ico');

    mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 1024,
        minHeight: 700,
        icon: iconPath,
        title: 'POS Terminal - Meadow De Jalsa',
        autoHideMenuBar: true,
        backgroundColor: '#0f172a',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            webSecurity: false,
            backgroundThrottling: false,
        },
    });

    mainWindow.setMenuBarVisibility(false);

    if (isDev) {
        mainWindow.webContents.openDevTools({ mode: 'detach' });
    }

    mainWindow.webContents.on('before-input-event', (event, input) => {
        if (input.control && input.shift && input.key.toLowerCase() === 'i') {
            mainWindow.webContents.openDevTools({ mode: 'detach' });
        }
        if (input.key === 'F5') {
            mainWindow.webContents.reload();
        }
        if (input.control && input.key.toLowerCase() === 'r') {
            event.preventDefault();
        }
    });

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        shell.openExternal(url);
        return { action: 'deny' };
    });

    mainWindow.on('close', (event) => {
        if (!app.isQuitting) {
            event.preventDefault();
            mainWindow.hide();
        }
    });

    mainWindow.on('show', () => {
        if (servicesStarted) {
            console.log('🔄 Window shown, triggering auto-reload');
            mainWindow.webContents.reload();
        }
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

function createTray() {
    const rootPath = app.getAppPath();
    const iconPath = path.join(rootPath, 'public', 'favicon.ico');

    try {
        tray = new Tray(iconPath);
    } catch (e) {
        console.warn('Tray icon not found at:', iconPath, '. Skipping tray.');
        return;
    }

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Open POS Terminal',
            click: () => {
                if (mainWindow) {
                    mainWindow.show();
                    mainWindow.focus();
                }
            },
        },
        {
            label: 'Reload App',
            click: () => {
                if (mainWindow) {
                    mainWindow.webContents.reload();
                    mainWindow.show();
                }
            },
        },
        { type: 'separator' },
        {
            label: DESKTOP_MODE ? 'Mode: Desktop (Local)' : 'Mode: Production',
            enabled: false,
        },
        { type: 'separator' },
        {
            label: 'Quit',
            click: async () => {
                app.isQuitting = true;
                if (servicesStarted && processManager) {
                    await processManager.stopAll();
                }
                app.quit();
            },
        },
    ]);

    tray.setToolTip('POS Terminal - Meadow De Jalsa');
    tray.setContextMenu(contextMenu);

    tray.on('double-click', () => {
        if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
        }
    });
}

// --- APP LIFECYCLE ---
app.whenReady().then(async () => {
    console.log('🚀 App ready, initializing...');
    console.log('DESKTOP_MODE:', DESKTOP_MODE);
    console.log('isDev:', isDev);
    console.log('App Root:', app.getAppPath());

    createWindow();
    createTray();

    // Load the loading screen right away
    const loadingPath = path.join(app.getAppPath(), 'electron', 'loading.html');
    if (mainWindow) {
        console.log('📂 Loading splash screen from:', loadingPath);
        mainWindow.loadFile(loadingPath)
            .then(() => console.log('✅ Splash screen loaded'))
            .catch(err => console.error('❌ Failed to load loading.html:', err));
    }

    // Start services in background
    if (DESKTOP_MODE) {
        console.log('Desktop mode active, starting services...');
        try {
            await startServices();
            console.log('✅ Services started, loading app...');

            if (mainWindow) {
                if (isDev) {
                    const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:8080';
                    mainWindow.loadURL(`${devServerUrl}/#/pos/login`);
                } else {
                    const indexPath = path.join(app.getAppPath(), 'dist', 'index.html');
                    console.log('📂 Loading production URL:', indexPath);
                    mainWindow.loadURL(pathToFileURL(indexPath).href + '#/pos/login');
                }
            }
        } catch (error) {
            console.error('Startup failed:', error);
            app.quit();
        }
    } else {
        console.log('Desktop mode NOT active, loading direct app...');
        if (mainWindow) {
            if (isDev) {
                const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:8080';
                mainWindow.loadURL(`${devServerUrl}/#/pos/login`);
            } else {
                const indexPath = path.join(app.getAppPath(), 'dist', 'index.html');
                mainWindow.loadURL(pathToFileURL(indexPath).href + '#/pos/login');
            }
        }
    }
});

app.on('second-instance', () => {
    if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.reload();
    }
});

app.on('window-all-closed', (e) => {
    if (process.platform !== 'darwin') {
        e.preventDefault();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});

app.on('before-quit', async () => {
    if (servicesStarted && processManager) {
        console.log('🛑 Cleaning up services before quit...');
        await processManager.stopAll();
    }
});

process.on('uncaughtException', (error) => {
    console.error('🔥 Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('🔥 Unhandled Rejection at:', promise, 'reason:', reason);
});
