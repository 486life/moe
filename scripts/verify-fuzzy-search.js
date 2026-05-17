'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.MOE_DB_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'moe-fuzzy-'));

const db = require('../main/database');
const searchEngine = require('../main/search-engine');

async function verify() {
  await db.init();
  let passed = 0;
  let failed = 0;

  function assert(label, condition) {
    if (condition) {
      console.log(`  PASS: ${label}`);
      passed++;
    } else {
      console.log(`  FAIL: ${label}`);
      failed++;
    }
  }

  // Create test items
  const items = [
    db.createItem({ title: '管理工具', url: 'http://manage.example.com', type: 'url', tags: '["管理","admin"]' }),
    db.createItem({ title: 'Google Chrome', url: 'C:/Program Files/chrome.exe', type: 'app', tags: '["浏览器","web"]' }),
    db.createItem({ title: 'Visual Studio Code', url: 'C:/Program Files/code.exe', type: 'app', tags: '["编辑器"]' }),
    db.createItem({ title: '项目文件夹', url: 'D:/projects', type: 'folder', tags: '[]' }),
    db.createItem({ title: 'GitHub', url: 'https://github.com', type: 'url', tags: '["开发"]' }),
  ];
  const ids = items.map(i => i.id);

  console.log('\n--- Pinyin Search Tests ---');

  // Full pinyin
  assert('guanli matches 管理工具',
    searchEngine.query('guanli', db).some(r => r.title === '管理工具'));
  assert('guanligongju matches 管理工具',
    searchEngine.query('guanligongju', db).some(r => r.title === '管理工具'));

  // First letter
  assert('gl matches 管理工具',
    searchEngine.query('gl', db).some(r => r.title === '管理工具'));
  assert('gc matches Google Chrome',
    searchEngine.query('gc', db).some(r => r.title === 'Google Chrome'));
  assert('vsc matches Visual Studio Code',
    searchEngine.query('vsc', db).some(r => r.title === 'Visual Studio Code'));
  assert('xm matches 项目文件夹',
    searchEngine.query('xm', db).some(r => r.title === '项目文件夹'));

  console.log('\n--- Fuzzy Search Tests ---');

  // Fuzzy on original text
  assert('chr matches Chrome',
    searchEngine.query('chr', db).some(r => r.title === 'Google Chrome'));
  assert('vsc matches VS Code',
    searchEngine.query('vsc', db).some(r => r.title === 'Visual Studio Code'));
  assert('git matches GitHub',
    searchEngine.query('git', db).some(r => r.title === 'GitHub'));

  // Chinese substring
  assert('管理 matches 管理工具',
    searchEngine.query('管理', db).some(r => r.title === '管理工具'));
  assert('项目 matches 项目文件夹',
    searchEngine.query('项目', db).some(r => r.title === '项目文件夹'));

  // Tag match
  assert('admin tag matches 管理工具',
    searchEngine.query('admin', db).some(r => r.title === '管理工具'));
  assert('liulanqi pinyin matches Chrome (浏览器 tag)',
    searchEngine.query('liulanqi', db).some(r => r.title === 'Google Chrome'));

  console.log('\n--- Negative Tests ---');
  assert('xyz matches none of our items',
    !searchEngine.query('xyz', db).some(r => ids.includes(r.id)));
  assert('qqqqq matches nothing',
    searchEngine.query('qqqqq', db).length === 0);

  console.log('\n--- Empty Query Test ---');
  assert('empty query returns items',
    searchEngine.query('', db).length >= ids.length);

  // Cleanup
  for (const id of ids) db.deleteItem(id);

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

verify().catch(err => {
  console.error('Verification failed:', err);
  process.exit(1);
});
