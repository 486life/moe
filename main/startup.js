async function startApp({
  db,
  windows,
  hotkeys,
  createClipboardHistoryService,
  clipboard,
  logger = console,
  onDbReady = () => {},
  onDbError = () => {},
}) {
  windows.createSearchWindow();

  try {
    await db.init();
    onDbReady();
  } catch (error) {
    onDbError(error);
    throw error;
  }

  const clipboardHistoryService = createClipboardHistoryService({
    clipboard,
    store: db,
    intervalMs: 1000,
    logger,
  });
  clipboardHistoryService.start();

  const settings = db.getSettings();
  hotkeys.register(settings.hotkey);

  return { clipboardHistoryService };
}

module.exports = {
  startApp,
};
