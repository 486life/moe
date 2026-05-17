const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

const DB_DIR = process.env.MOE_DB_DIR || path.join(os.homedir(), 'AppData', 'Roaming', 'moe');
const DB_PATH = path.join(DB_DIR, 'moe.db');

let db = null;

async function init() {
  ensureDbDir();
  const SQL = await initSqlJs();
  db = loadDatabase(SQL);

  createSchema();
  runMigrations();
  save();
}

function ensureDbDir() {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
}

function loadDatabase(SQL) {
  if (!fs.existsSync(DB_PATH)) {
    return new SQL.Database();
  }

  const buffer = fs.readFileSync(DB_PATH);
  return new SQL.Database(buffer);
}

function createSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('url','folder','app')),
      tags TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      last_accessed_at TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS clipboard_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content TEXT NOT NULL,
      content_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      last_used_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS pinyin_index (
      item_id INTEGER PRIMARY KEY,
      title_pinyin TEXT NOT NULL DEFAULT '',
      title_first TEXT NOT NULL DEFAULT '',
      url_pinyin TEXT NOT NULL DEFAULT '',
      tags_pinyin TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    )
  `);
}

function runMigrations() {
  addColumnIfMissing('items', 'last_accessed_at', 'TEXT');
  addColumnIfMissing('notes', 'title', "TEXT NOT NULL DEFAULT ''");
  rebuildMissingPinyinIndex();
}

function addColumnIfMissing(table, column, definition) {
  const columns = queryAll(`PRAGMA table_info(${table})`).map(row => row.name);
  if (columns.includes(column)) return;
  db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function getTagsText(tagsJson) {
  try {
    const tags = JSON.parse(tagsJson || '[]');
    return Array.isArray(tags) ? tags.join(' ') : '';
  } catch {
    return '';
  }
}

function getItemPinyinFields(item) {
  const { toPinyin } = require('./pinyin');
  const titlePy = toPinyin(item.title || '');
  const urlPy = toPinyin(item.url || '');
  const tagsPy = toPinyin(getTagsText(item.tags));

  return {
    titlePinyin: titlePy.full,
    titleFirst: titlePy.first,
    urlPinyin: urlPy.full,
    tagsPinyin: tagsPy.full,
  };
}

function writePinyinIndex(item) {
  const fields = getItemPinyinFields(item);
  getDb().run(
    `INSERT OR REPLACE INTO pinyin_index (item_id, title_pinyin, title_first, url_pinyin, tags_pinyin) VALUES (?, ?, ?, ?, ?)`,
    [item.id, fields.titlePinyin, fields.titleFirst, fields.urlPinyin, fields.tagsPinyin]
  );
}

function rebuildMissingPinyinIndex() {
  try {
    const missingItems = queryAll(`
      SELECT i.id, i.title, i.url, i.tags
      FROM items i
      LEFT JOIN pinyin_index p ON i.id = p.item_id
      WHERE p.item_id IS NULL
    `);

    for (const item of missingItems) {
      writePinyinIndex(item);
    }
  } catch (err) {
    console.error('Pinyin index migration error:', err.message);
  }
}

function save() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function getDb() {
  if (!db) throw new Error('Database not initialized');
  return db;
}

function queryAll(sql, params) {
  const stmt = getDb().prepare(sql);
  if (params) stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : undefined;
}

function searchItems(keyword) {
  if (!keyword || !keyword.trim()) {
    return queryAll('SELECT * FROM items ORDER BY last_accessed_at DESC NULLS LAST, updated_at DESC LIMIT 50');
  }
  const like = `%${keyword.trim()}%`;
  return queryAll(
    `SELECT * FROM items
     WHERE title LIKE ? OR url LIKE ? OR tags LIKE ?
     ORDER BY
       CASE WHEN title LIKE ? THEN 0 ELSE 1 END,
       CASE WHEN tags LIKE ? THEN 0 ELSE 1 END,
       CASE WHEN url LIKE ? THEN 0 ELSE 1 END,
       last_accessed_at DESC NULLS LAST,
       updated_at DESC
     LIMIT 8`,
    [like, like, like, like, like, like]
  );
}

function getAllItems() {
  return queryAll('SELECT * FROM items ORDER BY updated_at DESC');
}

function getItemById(id) {
  return queryOne('SELECT * FROM items WHERE id = ?', [id]);
}

function updatePinyinIndex(id) {
  const item = getItemById(id);
  if (!item) return;

  writePinyinIndex(item);
  save();
}

function getAllItemsWithPinyin() {
  return queryAll(`
    SELECT i.*, p.title_pinyin, p.title_first, p.url_pinyin, p.tags_pinyin
    FROM items i
    LEFT JOIN pinyin_index p ON i.id = p.item_id
    ORDER BY i.updated_at DESC
  `);
}

function parseTagsInput(tags) {
  if (typeof tags === 'string') {
    const trimmed = tags.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : trimmed.split(',').map(t => t.trim()).filter(Boolean);
    } catch {
      return trimmed.split(',').map(t => t.trim()).filter(Boolean);
    }
  }
  return Array.isArray(tags) ? tags : [];
}

function createItem({ title, url, type, tags }) {
  const parsedTags = parseTagsInput(tags);
  getDb().run(
    'INSERT INTO items (title, url, type, tags) VALUES (?, ?, ?, ?)',
    [title, url, type, JSON.stringify(parsedTags)]
  );
  const id = queryOne('SELECT last_insert_rowid() as id').id;
  save();
  updatePinyinIndex(id);
  return getItemById(id);
}

function updateItem(id, { title, url, type, tags }) {
  const parsedTags = parseTagsInput(tags);
  getDb().run(
    `UPDATE items SET title = ?, url = ?, type = ?, tags = ?, updated_at = datetime('now','localtime') WHERE id = ?`,
    [title, url, type, JSON.stringify(parsedTags), id]
  );
  save();
  updatePinyinIndex(id);
  return getItemById(id);
}

function deleteItem(id) {
  getDb().run('DELETE FROM items WHERE id = ?', [id]);
  getDb().run('DELETE FROM pinyin_index WHERE item_id = ?', [id]);
  save();
}

function touchAccessTime(id) {
  getDb().run(
    `UPDATE items SET last_accessed_at = datetime('now','localtime') WHERE id = ?`,
    [id]
  );
  save();
}

let clipboardTimestampSequence = 0;

function clipboardTimestamp() {
  clipboardTimestampSequence += 1;
  return `${new Date().toISOString()}-${String(clipboardTimestampSequence).padStart(6, '0')}`;
}

function hashClipboardContent(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function pruneClipboardHistory(limit = 100) {
  getDb().run(
    `DELETE FROM clipboard_history
     WHERE id NOT IN (
       SELECT id FROM clipboard_history
       ORDER BY last_used_at DESC, created_at DESC
       LIMIT ?
     )`,
    [limit]
  );
  save();
}

function upsertClipboardText(content) {
  if (typeof content !== 'string' || content.length === 0) return undefined;

  const contentHash = hashClipboardContent(content);
  const existing = queryOne('SELECT id FROM clipboard_history WHERE content_hash = ?', [contentHash]);

  const now = clipboardTimestamp();

  if (existing) {
    getDb().run(
      `UPDATE clipboard_history
       SET content = ?, last_used_at = ?
       WHERE id = ?`,
      [content, now, existing.id]
    );
  } else {
    getDb().run(
      `INSERT INTO clipboard_history (content, content_hash, last_used_at)
       VALUES (?, ?, ?)`,
      [content, contentHash, now]
    );
  }

  pruneClipboardHistory(100);
  save();

  const row = existing
    ? getClipboardHistoryItem(existing.id)
    : queryOne('SELECT * FROM clipboard_history WHERE content_hash = ?', [contentHash]);
  return row;
}

function searchClipboardHistory(keyword) {
  const trimmed = typeof keyword === 'string' ? keyword.trim() : '';
  if (!trimmed) {
    return queryAll(
      `SELECT * FROM clipboard_history
       ORDER BY last_used_at DESC, created_at DESC
       LIMIT 100`
    );
  }

  const like = `%${trimmed}%`;
  return queryAll(
    `SELECT * FROM clipboard_history
     WHERE content LIKE ?
     ORDER BY last_used_at DESC, created_at DESC
     LIMIT 100`,
    [like]
  );
}

function getClipboardHistoryItem(id) {
  return queryOne('SELECT * FROM clipboard_history WHERE id = ?', [id]);
}

function touchClipboardHistory(id) {
  getDb().run(
    `UPDATE clipboard_history
     SET last_used_at = ?
     WHERE id = ?`,
    [clipboardTimestamp(), id]
  );
  save();
}

function getAllTags() {
  const rows = queryAll('SELECT tags FROM items');
  const tagSet = new Set();
  for (const row of rows) {
    try {
      const arr = JSON.parse(row.tags);
      for (const tag of arr) tagSet.add(tag);
    } catch {}
  }
  return Array.from(tagSet).sort();
}

function getSettings() {
  const row = queryOne("SELECT value FROM settings WHERE key = 'hotkey'");
  return { hotkey: row ? row.value : 'Alt+Space' };
}

function setSetting(key, value) {
  getDb().run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
  save();
}

// --- Notes ---

function createNote({ title, content }) {
  if (!content || typeof content !== 'string' || !content.trim()) return undefined;
  const t = (title || '').trim();
  getDb().run('INSERT INTO notes (title, content) VALUES (?, ?)', [t, content.trim()]);
  const id = queryOne('SELECT last_insert_rowid() as id').id;
  pruneNotes(200);
  save();
  return queryOne('SELECT * FROM notes WHERE id = ?', [id]);
}

function getAllNotes() {
  return queryAll('SELECT * FROM notes ORDER BY created_at DESC LIMIT 200');
}

function searchNotes(keyword) {
  const trimmed = typeof keyword === 'string' ? keyword.trim() : '';
  if (!trimmed) return getAllNotes();
  const like = `%${trimmed}%`;
  return queryAll(
    `SELECT * FROM notes WHERE title LIKE ? OR content LIKE ? ORDER BY created_at DESC LIMIT 50`,
    [like, like]
  );
}

function deleteNote(id) {
  getDb().run('DELETE FROM notes WHERE id = ?', [id]);
  save();
}

function pruneNotes(limit) {
  getDb().run(
    `DELETE FROM notes WHERE id NOT IN (SELECT id FROM notes ORDER BY created_at DESC LIMIT ?)`,
    [limit]
  );
  save();
}

module.exports = {
  init,
  getDb,
  searchItems,
  getAllItems,
  getAllItemsWithPinyin,
  updatePinyinIndex,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
  touchAccessTime,
  upsertClipboardText,
  searchClipboardHistory,
  getClipboardHistoryItem,
  touchClipboardHistory,
  pruneClipboardHistory,
  getAllTags,
  getSettings,
  setSetting,
  createNote,
  getAllNotes,
  searchNotes,
  deleteNote,
  pruneNotes
};
