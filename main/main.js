const { app, globalShortcut, dialog, clipboard } = require('electron');
const db = require('./database');
const { launch } = require('./launcher');
const searchEngine = require('./search-engine');
const { createClipboardHistoryService } = require('./clipboard-history-service');
const { getAutoStart, setAutoStart } = require('./auto-start');
const { createHotkeyService } = require('./hotkey-service');
const { registerIpcHandlers } = require('./ipc-handlers');
const { createWindowManager } = require('./window-manager');
const { startApp } = require('./startup');
const calc = require('./calc');

const windows = createWindowManager();
const hotkeys = createHotkeyService({
  globalShortcut,
  onHotkey: windows.toggleSearch,
  logger: console,
});

let clipboardHistoryService = null;
let resolveDbReady;
let rejectDbReady;
const dbReady = new Promise((resolve, reject) => {
  resolveDbReady = resolve;
  rejectDbReady = reject;
});

registerIpcHandlers({
  app,
  clipboard,
  dialog,
  db,
  searchEngine,
  launch,
  calc,
  autoStart: { getAutoStart, setAutoStart },
  hotkeys,
  windows,
  waitForDbReady: () => dbReady,
});

app.whenReady().then(async () => {
  const services = await startApp({
    db,
    windows,
    hotkeys,
    createClipboardHistoryService,
    clipboard,
    logger: console,
    onDbReady: resolveDbReady,
    onDbError: rejectDbReady,
  });
  clipboardHistoryService = services.clipboardHistoryService;
});

app.on('will-quit', () => {
  if (clipboardHistoryService) {
    clipboardHistoryService.stop();
  }
  hotkeys.unregisterAll();
});

app.on('window-all-closed', () => {
  // Keep running in background.
});
