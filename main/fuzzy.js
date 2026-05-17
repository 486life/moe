'use strict';

function fuzzyMatch(query, text) {
  if (!query || !text) return { match: false, score: 0 };

  const q = query.toLowerCase();
  const t = text.toLowerCase();

  // Fast path: exact substring
  const substrIdx = t.indexOf(q);
  if (substrIdx !== -1) {
    let score = 100 - substrIdx;
    if (substrIdx === 0) score += 8;
    return { match: true, score };
  }

  // Fuzzy character match
  let qi = 0;
  let score = 0;
  let lastMatchIdx = -2;
  let consecutive = 0;

  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      // Consecutive bonus
      if (ti === lastMatchIdx + 1) {
        consecutive++;
        score += 10;
      } else {
        consecutive = 0;
      }

      // Word boundary bonus (after space, dash, slash, dot)
      if (ti === 0 || ' -/._\\'.includes(t[ti - 1])) {
        score += 5;
      }

      // Start of string bonus
      if (ti === 0) {
        score += 8;
      }

      // Position penalty: prefer earlier matches
      score += Math.max(0, 10 - ti);

      lastMatchIdx = ti;
      qi++;
    }
  }

  if (qi !== q.length) return { match: false, score: 0 };

  return { match: true, score };
}

module.exports = { fuzzyMatch };