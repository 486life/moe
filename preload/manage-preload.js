const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('moeAPI', {
  getAllItems: () => ipcRenderer.invoke('items:getAll'),
  getItemById: (id) => ipcRenderer.invoke('items:getById', id),
  createItem: (data) => ipcRenderer.invoke('items:create', data),
  updateItem: (id, data) => ipcRenderer.invoke('items:update', id, data),
  deleteItem: (id) => ipcRenderer.invoke('items:delete', id),
  getAllTags: () => ipcRenderer.invoke('tags:getAll'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setHotkey: (accelerator) => ipcRenderer.invoke('settings:setHotkey', accelerator),
  getAutoStart: () => ipcRenderer.invoke('settings:getAutoStart'),
  setAutoStart: (enabled) => ipcRenderer.invoke('settings:setAutoStart', enabled),
  openFileDialog: (filters) => ipcRenderer.invoke('dialog:openFile', filters),
  openFolderDialog: () => ipcRenderer.invoke('dialog:openFolder'),
});