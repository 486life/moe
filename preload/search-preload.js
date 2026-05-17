const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('moeAPI', {
  search: (keyword) => ipcRenderer.invoke('search:query', keyword),
  launch: (item) => ipcRenderer.invoke('search:launch', item),
  openManage: () => ipcRenderer.invoke('search:openManage'),
  setClickThrough: (through) => ipcRenderer.invoke('search:setClickThrough', through),
  hide: () => ipcRenderer.invoke('search:hide'),
  searchClipboardHistory: (keyword) => ipcRenderer.invoke('clipboard:searchHistory', keyword),
  copyClipboardHistoryItem: (id) => ipcRenderer.invoke('clipboard:copyHistoryItem', id),
  createNote: (content) => ipcRenderer.invoke('notes:create', content),
  searchNotes: (keyword) => ipcRenderer.invoke('notes:search', keyword),
  deleteNote: (id) => ipcRenderer.invoke('notes:delete', id),
  evaluateExpression: (expr) => ipcRenderer.invoke('calc:evaluate', expr),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  onFocus: (callback) => {
    ipcRenderer.on('search:focus', () => callback());
  },
  onHide: (callback) => {
    ipcRenderer.on('search:hidden', () => callback());
  }
});