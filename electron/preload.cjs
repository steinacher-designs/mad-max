const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('madmaxDesktop', {
  version: process.versions.electron,
  saveFile: (name, bytes) => ipcRenderer.invoke('madmax:saveFile', name, bytes),
  autosave: (json) => ipcRenderer.invoke('madmax:autosave', json),
  openAutosaveFolder: () => ipcRenderer.invoke('madmax:openAutosaveFolder'),
});
