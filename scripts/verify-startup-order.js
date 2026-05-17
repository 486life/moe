const assert = require('assert');
const { startApp } = require('../main/startup');

async function run() {
  const events = [];
  let resolveDbInit;
  const dbInit = new Promise((resolve) => {
    resolveDbInit = resolve;
  });

  const windows = {
    createSearchWindow: () => events.push('create-search-window'),
    toggleSearch: () => {},
  };

  const db = {
    init: () => {
      events.push('db-init-start');
      return dbInit.then(() => events.push('db-init-done'));
    },
    getSettings: () => {
      events.push('get-settings');
      return { hotkey: 'Alt+Space' };
    },
  };

  const clipboardHistoryService = {
    start: () => events.push('clipboard-start'),
  };

  const startPromise = startApp({
    db,
    windows,
    hotkeys: {
      register: () => events.push('hotkey-register'),
    },
    createClipboardHistoryService: () => clipboardHistoryService,
    clipboard: {},
    logger: { error: () => {} },
  });

  assert.deepStrictEqual(events, ['create-search-window', 'db-init-start']);

  resolveDbInit();
  await startPromise;

  assert.deepStrictEqual(events, [
    'create-search-window',
    'db-init-start',
    'db-init-done',
    'clipboard-start',
    'get-settings',
    'hotkey-register',
  ]);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
