const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  deviceStatus: () => ipcRenderer.invoke('device-status'),
  toggleCollapse: () => ipcRenderer.invoke('toggle-collapse'),
});
