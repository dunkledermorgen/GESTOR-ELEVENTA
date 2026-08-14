const { app, BrowserWindow, shell, ipcMain } = require('electron');
const path = require('path');
const { fork } = require('child_process');

let mainWindow = null;
let serverProcess = null;

// Determine if we are running in development mode
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const PORT = process.env.PORT || 3000;

function startBackendServer() {
  if (isDev) {
    console.log('[Electron] Running in Development mode. Server handled by Vite/tsx.');
    return;
  }

  // Production mode: start bundled Express server (dist/server.cjs)
  const serverPath = path.join(__dirname, '../dist/server.cjs');
  try {
    console.log('[Electron] Spawning production backend server from:', serverPath);
    serverProcess = fork(serverPath, [], {
      env: { ...process.env, NODE_ENV: 'production', PORT: PORT },
      silent: false
    });

    serverProcess.on('error', (err) => {
      console.error('[Electron] Failed to start backend server:', err);
    });

    serverProcess.on('exit', (code, signal) => {
      console.log(`[Electron] Backend server exited with code ${code} and signal ${signal}`);
    });
  } catch (err) {
    console.error('[Electron] Error spawning server process:', err);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    title: 'GESTOR PEDIDOS ELEVENTA - BambuCode PDV',
    icon: path.join(__dirname, '../assets/icon.png'),
    autoHideMenuBar: true, // Hide default Windows menu bar for a clean native Eleventa look
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      sandbox: false
    }
  });

  // Open external links (e.g. Google Drive / Sheets) in the default desktop browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  if (isDev) {
    // Development mode: load Vite dev server URL
    const devUrl = process.env.VITE_DEV_SERVER_URL || `http://localhost:${PORT}`;
    mainWindow.loadURL(devUrl);
  } else {
    // Production mode: connect to Express server with retry for 100% API & relative asset compatibility
    const appUrl = `http://localhost:${PORT}`;
    const loadApp = (attempts = 0) => {
      mainWindow.loadURL(appUrl).catch(() => {
        if (attempts < 15) {
          setTimeout(() => loadApp(attempts + 1), 300);
        } else {
          // Fallback to direct file loading if server doesn't respond
          const indexPath = path.join(__dirname, '../dist/index.html');
          mainWindow.loadFile(indexPath);
        }
      });
    };
    loadApp();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// App lifecycle
app.whenReady().then(() => {
  startBackendServer();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (serverProcess) {
    serverProcess.kill();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (serverProcess) {
    serverProcess.kill();
  }
});

// IPC communication handlers
ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});

ipcMain.handle('get-platform', () => {
  return process.platform;
});
