'use strict';

const { pinyin } = require('pinyin-pro');

function toPinyin(text) {
  if (!text || typeof text !== 'string') return { full: '', first: '' };

  const fullArr = pinyin(text, { toneType: 'none', type: 'array' });
  const firstArr = pinyin(text, { toneType: 'none', pattern: 'first', type: 'array' });

  // pinyin-pro returns individual chars for non-Chinese, syllables for Chinese.
  // Merge consecutive single-char elements back into words.
  function mergeWords(arr) {
    const result = [];
    let buf = '';
    for (const item of arr) {
      if (item.length === 1) {
        buf += item;
      } else {
        if (buf) { result.push(buf); buf = ''; }
        result.push(item);
      }
    }
    if (buf) result.push(buf);
    return result.join(' ');
  }

  const full = mergeWords(fullArr).replace(/\s+/g, ' ').toLowerCase().trim();
  const first = firstArr.filter(s => s.trim()).join('').toLowerCase();

  return { full, first };
}

module.exports = { toPinyin };