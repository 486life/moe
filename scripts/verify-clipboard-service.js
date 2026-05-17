const assert = require('assert');
const { createClipboardHistoryService } = require('../main/clipboard-history-service');

async function run() {
  const saved = [];
  let clipboardText = '';

  const service = createClipboardHistoryService({
    clipboard: {
      readText: () => clipboardText,
    },
    store: {
      upsertClipboardText: (content) => saved.push(content),
    },
    intervalMs: 1000,
    logger: {
      error: () => {},
    },
  });

  service.pollOnce();
  assert.deepStrictEqual(saved, [], 'empty clipboard text should be ignored');

  clipboardText = 'first text';
  service.pollOnce();
  assert.deepStrictEqual(saved, ['first text'], 'new clipboard text should be saved');

  service.pollOnce();
  assert.deepStrictEqual(saved, ['first text'], 'same clipboard text should not be saved twice');

  clipboardText = 'second text';
  service.pollOnce();
  assert.deepStrictEqual(saved, ['first text', 'second text'], 'changed clipboard text should be saved');

  service.start();
  service.stop();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
