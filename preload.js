const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  deviceStatus: () => ipcRenderer.invoke('device-status'),
  fetchGeneratedImage: (url) => ipcRenderer.invoke('fetch-generated-image', url),
  setCollapsed: (collapsed) => ipcRenderer.invoke('set-collapsed', collapsed),
  setWorkPanel: (open, dir) => ipcRenderer.invoke('set-work-panel', open, dir),
  moveWindowBy: (dx, dy) => ipcRenderer.invoke('window-move-by', dx, dy),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  readClipboard: () => ipcRenderer.invoke('clipboard-read'),
  writeClipboardText: (text) => ipcRenderer.invoke('clipboard-write-text', text),
  writeClipboardImage: (dataUrl) => ipcRenderer.invoke('clipboard-write-image', dataUrl),
  searchSources: (query) => ipcRenderer.invoke('search-sources', query),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  /* Local Whisper: renderer sends 16kHz mono Float32Array samples,
     main process returns the transcript. Progress events report the
     one-time model download. */
  transcribeLocal: (payload) => ipcRenderer.invoke('transcribe-local', payload),
  warmLocalWhisper: (payload) => ipcRenderer.invoke('warm-local-whisper', payload),
  saveImage: (payload) => ipcRenderer.invoke('save-image', payload),
  captionLocalVision: (payload) => ipcRenderer.invoke('local-vision-caption', payload),
  localVisionStatus: () => ipcRenderer.invoke('local-vision-status'),
  runCode: (payload) => ipcRenderer.invoke('run-code', payload),
  runShell: (payload) => ipcRenderer.invoke('run-shell', payload),
  onLocalVisionProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on('local-vision-progress', listener);
    return () => ipcRenderer.removeListener('local-vision-progress', listener);
  },
  onLocalWhisperProgress: (callback) => {
    const listener = (_event, progress) => callback(progress);
    ipcRenderer.on('local-whisper-progress', listener);
    return () => ipcRenderer.removeListener('local-whisper-progress', listener);
  },
});
