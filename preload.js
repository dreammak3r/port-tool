const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('electronAPI', {
  getPorts: () => ipcRenderer.invoke('get-ports'),
  killProcess: (pid) => ipcRenderer.invoke('kill-process', pid),
  setAlwaysOnTop: (flag) => ipcRenderer.send('set-always-on-top', flag),
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  getPortProxy: () => ipcRenderer.invoke('get-portproxy'),
  addPortProxy: (rule) => ipcRenderer.invoke('add-portproxy', rule),
  removePortProxy: (rule) => ipcRenderer.invoke('remove-portproxy', rule)
});
