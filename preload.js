const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('puroro', {
  loadLibrary: () => ipcRenderer.invoke('load-library'),
  chooseFolder: () => ipcRenderer.invoke('choose-folder'),

  getPlaylists: () => ipcRenderer.invoke('get-playlists'),
  savePlaylists: (playlists) => ipcRenderer.invoke('save-playlists', playlists),

  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
});
