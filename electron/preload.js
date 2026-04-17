const { contextBridge, ipcRenderer } = require('electron');

// Expose a flag so the React app can detect if it's running inside Electron
contextBridge.exposeInMainWorld('electronAPI', {
    isElectron: true,
    platform: process.platform,
    versions: {
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        node: process.versions.node,
    },
    quitApp: () => ipcRenderer.send('quit-app'),
    getServiceStatus: () => ipcRenderer.invoke('get-service-status'),
    restartServices: () => ipcRenderer.invoke('restart-services'),
});
