const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  deviceStatus: () => ipcRenderer.invoke('device-status'),
  setCollapsed: (collapsed) => ipcRenderer.invoke('set-collapsed', collapsed),
  moveWindowBy: (dx, dy) => ipcRenderer.invoke('window-move-by', dx, dy),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  searchSources: (query) => ipcRenderer.invoke('search-sources', query),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
});
