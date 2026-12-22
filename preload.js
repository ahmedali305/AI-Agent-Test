const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  deviceStatus: () => ipcRenderer.invoke('device-status'),
  setCollapsed: (collapsed) => ipcRenderer.invoke('set-collapsed', collapsed),
  moveWindowBy: (dx, dy) => ipcRenderer.invoke('window-move-by', dx, dy),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  searchSources: (query) => ipcRenderer.invoke('search-sources', query),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  /* Local Whisper: renderer sends 16kHz mono Float32Array samples,
     main process returns the transcript. Progress events report the
     one-time model download. */
  transcribeLocal: (payload) => ipcRenderer.invoke('transcribe-local', payload),
  onLocalWhisperProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on('local-whisper-progress', listener);
    return () => ipcRenderer.removeListener('local-whisper-progress', listener);
  },
});
