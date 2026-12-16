const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('velaDesktop', {
  start: (source, index) => ipcRenderer.invoke('torrent:start', source, index),
  choose: index => ipcRenderer.invoke('torrent:choose', index),
  stop: () => ipcRenderer.invoke('torrent:stop'),
});
