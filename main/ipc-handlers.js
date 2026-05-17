const { ipcMain } = require('electron');

function registerIpcHandlers({
  app,
  clipboard,
  dialog,
  db,
  searchEngine,
  launch,
  calc,
  autoStart,
  hotkeys,
  windows,
  waitForDbReady = () => Promise.resolve(),
}, deps = {}) {
  const ipc = deps.ipcMain || ipcMain;

  ipc.handle('search:query', async (_event, keyword) => {
    await waitForDbReady();
    return searchEngine.query(keyword, db);
  });

  ipc.handle('search:launch', async (_event, item) => {
    await waitForDbReady();
    if (item && item.id) db.touchAccessTime(item.id);
    launch(item);
    windows.hideSearch();
  });

  ipc.handle('search:openManage', () => {
    windows.showManageWindow();
  });

  ipc.handle('search:setClickThrough', (_event, through) => {
    windows.setSearchClickThrough(through);
  });

  ipc.handle('search:hide', () => {
    windows.hideSearch();
  });

  ipc.handle('clipboard:searchHistory', async (_event, keyword) => {
    try {
      await waitForDbReady();
      return db.searchClipboardHistory(keyword);
    } catch (error) {
      console.error('Failed to search clipboard history:', error);
      return [];
    }
  });

  ipc.handle('clipboard:copyHistoryItem', async (_event, id) => {
    await waitForDbReady();
    const item = db.getClipboardHistoryItem(id);
    if (!item) return { success: false };

    clipboard.writeText(item.content);
    db.touchClipboardHistory(id);
    windows.hideSearch();
    return { success: true };
  });

  ipc.handle('items:getAll', async () => {
    await waitForDbReady();
    return db.getAllItems();
  });
  ipc.handle('items:getById', async (_event, id) => {
    await waitForDbReady();
    return db.getItemById(id);
  });
  ipc.handle('items:create', async (_event, data) => {
    await waitForDbReady();
    return db.createItem(data);
  });
  ipc.handle('items:update', async (_event, id, data) => {
    await waitForDbReady();
    return db.updateItem(id, data);
  });
  ipc.handle('items:delete', async (_event, id) => {
    await waitForDbReady();
    return db.deleteItem(id);
  });

  ipc.handle('tags:getAll', async () => {
    await waitForDbReady();
    return db.getAllTags();
  });

  ipc.handle('settings:get', async () => {
    await waitForDbReady();
    return db.getSettings();
  });
  ipc.handle('settings:setHotkey', async (_event, accelerator) => {
    await waitForDbReady();
    const success = hotkeys.register(accelerator);
    if (success) {
      db.setSetting('hotkey', accelerator);
    }
    return success;
  });

  ipc.handle('settings:getAutoStart', () => autoStart.getAutoStart());
  ipc.handle('settings:setAutoStart', (_event, enabled) => autoStart.setAutoStart(enabled));

  ipc.handle('notes:create', async (_event, data) => {
    await waitForDbReady();
    if (typeof data === 'string') return db.createNote({ title: '', content: data });
    return db.createNote(data);
  });

  ipc.handle('notes:search', async (_event, keyword) => {
    await waitForDbReady();
    return db.searchNotes(keyword);
  });
  ipc.handle('notes:delete', async (_event, id) => {
    await waitForDbReady();
    db.deleteNote(id);
    return true;
  });

  ipc.handle('calc:evaluate', (_event, expr) => calc.evaluate(expr));
  ipc.handle('app:quit', () => app.quit());

  ipc.handle('dialog:openFile', async (_event, options) => {
    return dialog.showOpenDialog({
      properties: ['openFile'],
      ...options,
    });
  });

  ipc.handle('dialog:openFolder', async (_event, options) => {
    return dialog.showOpenDialog({
      properties: ['openDirectory'],
      ...options,
    });
  });
}

module.exports = {
  registerIpcHandlers,
};
