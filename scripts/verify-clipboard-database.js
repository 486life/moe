const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moe-clipboard-db-'));
process.env.MOE_DB_DIR = tempDir;

const db = require('../main/database');

async function run() {
  try {
    if (typeof db.upsertClipboardText !== 'function') {
      throw new TypeError('db.upsertClipboardText is not a function');
    }

    await db.init();

    const spaced = '  alpha text  \n';
    db.upsertClipboardText(spaced);
    db.upsertClipboardText('beta text');
    db.upsertClipboardText(spaced);

    const all = db.searchClipboardHistory('');
    assert.strictEqual(all.length, 2, 'duplicate clipboard text should not create a second row');
    assert.strictEqual(all[0].content, spaced, 'clipboard text should preserve original whitespace');

    const filtered = db.searchClipboardHistory('beta');
    assert.strictEqual(filtered.length, 1, 'keyword search should return matching clipboard text');
    assert.strictEqual(filtered[0].content, 'beta text');

    const item = db.getClipboardHistoryItem(filtered[0].id);
    assert.strictEqual(item.content, 'beta text', 'get by id should return the stored item');

    db.touchClipboardHistory(item.id);
    const touched = db.searchClipboardHistory('');
    assert.strictEqual(touched[0].id, item.id, 'touch should move the item to the top');

    for (let i = 0; i < 105; i += 1) {
      db.upsertClipboardText(`bulk ${i}`);
    }

    const pruned = db.searchClipboardHistory('');
    assert.strictEqual(pruned.length, 100, 'history should keep only the latest 100 rows');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
