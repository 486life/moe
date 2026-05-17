'use strict';

const { fuzzyMatch } = require('./fuzzy');

function query(keyword, db) {
  if (!keyword || !keyword.trim()) {
    return db.searchItems('');
  }

  const items = db.getAllItemsWithPinyin();
  const q = keyword.trim().toLowerCase();
  const hasLatin = /[a-z]/i.test(q);

  const scored = [];

  for (const item of items) {
    let bestScore = -1;
    let matched = false;

    const candidates = [
      item.title || '',
      item.url || '',
    ];

    // Add tags as candidates
    try {
      const tags = JSON.parse(item.tags || '[]');
      for (const tag of tags) candidates.push(tag);
    } catch {}

    // Add pinyin candidates (pre-computed from pinyin_index)
    if (hasLatin) {
      if (item.title_pinyin) candidates.push(item.title_pinyin);
      if (item.title_first) candidates.push(item.title_first);
      if (item.url_pinyin) candidates.push(item.url_pinyin);
      if (item.tags_pinyin) candidates.push(item.tags_pinyin);
    }

    for (const candidate of candidates) {
      const result = fuzzyMatch(q, candidate);
      if (result.match && result.score > bestScore) {
        bestScore = result.score;
        matched = true;
      }
    }

    if (matched) {
      const lastAccessed = item.last_accessed_at || '';
      const updatedAt = item.updated_at || '';
      scored.push({ item, score: bestScore, lastAccessed, updatedAt });
    }
  }

  // Sort by score DESC, then last_accessed_at DESC, then updated_at DESC
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.lastAccessed > b.lastAccessed) return -1;
    if (a.lastAccessed < b.lastAccessed) return 1;
    if (a.updatedAt > b.updatedAt) return -1;
    if (a.updatedAt < b.updatedAt) return 1;
    return 0;
  });

  return scored.slice(0, 8).map(s => s.item);
}

module.exports = { query };
