const assert = require('assert');

const handlers = new Map();
const { registerIpcHandlers } = require('../main/ipc-handlers');

function invoke(channel, ...args) {
  const handler = handlers.get(channel);
  if (!handler) throw new Error(`No handler registered for ${channel}`);
  return handler({}, ...args);
}

async function run() {
  let resolveReady;
  const dbReady = new Promise((resolve) => {
    resolveReady = resolve;
  });
  let dbReadyResolved = false;
  dbReady.then(() => {
    dbReadyResolved = true;
  });

  registerIpcHandlers({
    app: { quit: () => {} },
    clipboard: { writeText: () => {} },
    dialog: {},
    db: {
      searchItems: () => [],
      getAllItemsWithPinyin: () => [],
    },
    searchEngine: {
      query: () => {
        assert.strictEqual(dbReadyResolved, true, 'search should wait for database readiness');
        return ['ready'];
      },
    },
    launch: () => {},
    calc: { evaluate: () => ({ success: false }) },
    autoStart: {
      getAutoStart: () => false,
      setAutoStart: () => false,
    },
    hotkeys: { register: () => true },
    windows: {
      hideSearch: () => {},
      showManageWindow: () => {},
      setSearchClickThrough: () => {},
    },
    waitForDbReady: () => dbReady,
  }, {
    ipcMain: {
      handle: (channel, handler) => handlers.set(channel, handler),
    },
  });

  const searchPromise = invoke('search:query', '');
  await Promise.resolve();

  let settled = false;
  searchPromise.then(() => {
    settled = true;
  });
  await Promise.resolve();
  assert.strictEqual(settled, false, 'search promise should remain pending before db is ready');

  resolveReady();
  const result = await searchPromise;
  assert.deepStrictEqual(result, ['ready']);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
