const { contextBridge } = require('electron');

// Expose a minimal API if needed later
contextBridge.exposeInMainWorld('appInfo', {
  version: process.versions.electron,
});
