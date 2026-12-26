const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  deviceStatus: () => ipcRenderer.invoke('device-status'),
  deviceHealth: () => ipcRenderer.invoke('device-health'),
  deviceHealthPermission: (payload) => ipcRenderer.invoke('device-health-permission', payload),
  diskCleanupAnalyze: () => ipcRenderer.invoke('disk-cleanup-analyze'),
  diskCleanupRun: (payload) => ipcRenderer.invoke('disk-cleanup-run', payload),
  fetchGeneratedImage: (url) => ipcRenderer.invoke('fetch-generated-image', url),
  setCollapsed: (collapsed) => ipcRenderer.invoke('set-collapsed', collapsed),
  setWorkPanel: (open, dir) => ipcRenderer.invoke('set-work-panel', open, dir),
  moveWindowBy: (dx, dy) => ipcRenderer.invoke('window-move-by', dx, dy),
  dragStart: (point) => ipcRenderer.invoke('window-drag-start', point),
  dragMove: (point) => ipcRenderer.send('window-drag-move', point),
  dragEnd: () => ipcRenderer.invoke('window-drag-end'),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  focusWindow: () => ipcRenderer.invoke('focus-window'),
  readClipboard: () => ipcRenderer.invoke('clipboard-read'),
  writeClipboardText: (text) => ipcRenderer.invoke('clipboard-write-text', text),
  writeClipboardImage: (dataUrl) => ipcRenderer.invoke('clipboard-write-image', dataUrl),
  searchSources: (query) => ipcRenderer.invoke('search-sources', query),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  oauthConnect: (payload) => ipcRenderer.invoke('oauth-connect', payload),
  /* v0.7.4: a link inside a browser tab that wants a new window
     becomes a new Nemo browser tab instead. */
  onBrowserNewTab: (callback) => {
    const listener = (_event, url) => callback(url);
    ipcRenderer.on('browser-new-tab', listener);
    return () => ipcRenderer.removeListener('browser-new-tab', listener);
  },
  /* Local Whisper: renderer sends 16kHz mono Float32Array samples,
     main process returns the transcript. Progress events report the
     one-time model download. */
  transcribeLocal: (payload) => ipcRenderer.invoke('transcribe-local', payload),
  warmLocalWhisper: (payload) => ipcRenderer.invoke('warm-local-whisper', payload),
  saveImage: (payload) => ipcRenderer.invoke('save-image', payload),
  captionLocalVision: (payload) => ipcRenderer.invoke('local-vision-caption', payload),
  localVisionStatus: () => ipcRenderer.invoke('local-vision-status'),
  runCode: (payload) => ipcRenderer.invoke('run-code', payload),
  codeLanguages: () => ipcRenderer.invoke('code-languages'),
  projectWrite: (payload) => ipcRenderer.invoke('project-write', payload),
  projectApproveRun: (payload) => ipcRenderer.invoke('project-approve-run', payload),
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  onUpdateEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('update-event', listener);
    return () => ipcRenderer.removeListener('update-event', listener);
  },
  deviceAction: (payload) => ipcRenderer.invoke('device-action', payload),
  notify: (payload) => ipcRenderer.invoke('notify', payload),
  runShell: (payload) => ipcRenderer.invoke('run-shell', payload),
  /* v0.7.4 full terminal sessions */
  terminalShells: () => ipcRenderer.invoke('terminal-shells'),
  terminalStart: (payload) => ipcRenderer.invoke('terminal-start', payload),
  terminalInput: (payload) => ipcRenderer.invoke('terminal-input', payload),
  terminalInterrupt: (payload) => ipcRenderer.invoke('terminal-interrupt', payload),
  terminalResize: (payload) => ipcRenderer.invoke('terminal-resize', payload),
  terminalKill: (payload) => ipcRenderer.invoke('terminal-kill', payload),
  onTerminalData: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('terminal-data', listener);
    return () => ipcRenderer.removeListener('terminal-data', listener);
  },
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
