const { contextBridge, ipcRenderer } = require('electron');

// Expose protected APIs to renderer process securely
contextBridge.exposeInMainWorld('electronAPI', {
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  getPlatform: () => ipcRenderer.invoke('get-platform'),
  isElectron: true
});
