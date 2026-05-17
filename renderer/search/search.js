(function () {
  const searchInput = document.getElementById('searchInput');
  const resultsEl = document.getElementById('results');
  const inputHint = document.getElementById('inputHint');
  const inputGhost = document.getElementById('inputGhost');
  let results = [];
  let selectedIndex = -1;
  let resultMode = 'items';
  let debounceTimer = null;
  let currentHint = null; // { type: 'calc'|'command', text, fullText? }

  // --- Utilities ---

  function escapeHtml(str) {
    const el = document.createElement('span');
    el.textContent = str;
    return el.innerHTML;
  }

  function truncatePath(path) {
    if (!path) return '';
    if (path.length <= 60) return path;
    return '...' + path.slice(path.length - 57);
  }

  function parseTags(str) {
    if (!str) return [];
    try {
      const parsed = JSON.parse(str);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function firstLine(str) {
    return (str || '').split(/\r?\n/)[0].trim();
  }

  function compactText(str) {
    return (str || '').replace(/\s+/g, ' ').trim();
  }

  function truncateText(str, maxLength) {
    if (!str) return '';
    return str.length > maxLength ? `${str.slice(0, maxLength - 3)}...` : str;
  }

  // --- Icon map ---

  const iconMap = {
    url: '🌐',
    folder: '📁',
    app: '⚡',
    note: '📝',
  };

  // --- Search ---

  const MANAGE_KEYWORDS = ['config', '管理', '设置', 'set'];
  const EXIT_KEYWORDS = ['exit', 'quit', '退出'];
  const CLIPBOARD_KEYWORDS = ['clip', 'cb', '剪贴板', 'cp'];
  const NOTE_KEYWORDS = ['note', '笔记'];

  function parseNoteQuery(keyword) {
    if (!keyword) return null;
    const trimmed = keyword.trim();
    if (trimmed.startsWith('>')) {
      const rest = trimmed.slice(1).trim();
      return rest === '' ? '' : rest;
    }
    const lower = trimmed.toLowerCase();
    for (const trigger of NOTE_KEYWORDS) {
      const triggerLower = trigger.toLowerCase();
      if (lower === triggerLower) return '';
      if (lower.startsWith(triggerLower + ' ')) return trimmed.slice(trigger.length).trim();
    }
    return null;
  }

  function isManageHint(keyword) {
    if (!keyword) return false;
    const lower = keyword.toLowerCase();
    return MANAGE_KEYWORDS.some(k => k.startsWith(lower));
  }

  function isExitHint(keyword) {
    if (!keyword) return false;
    const lower = keyword.toLowerCase();
    return EXIT_KEYWORDS.some(k => k.startsWith(lower));
  }

  function parseClipboardQuery(keyword) {
    if (!keyword) return null;
    const trimmed = keyword.trim();
    const lower = trimmed.toLowerCase();

    for (const trigger of CLIPBOARD_KEYWORDS) {
      const triggerLower = trigger.toLowerCase();
      if (lower === triggerLower) {
        return '';
      }
      if (lower.startsWith(`${triggerLower} `)) {
        return trimmed.slice(trigger.length).trim();
      }
    }

    return null;
  }

  function isManageCommand(keyword) {
    if (!keyword) return null;
    const lower = keyword.toLowerCase();
    for (const cmd of MANAGE_KEYWORDS) {
      if (cmd.startsWith(lower) || cmd === lower) return cmd;
    }
    return null;
  }

  function findCommandCompletion(keyword) {
    if (!keyword) return null;
    const lower = keyword.toLowerCase();
    for (const cmd of MANAGE_KEYWORDS) {
      if (cmd.startsWith(lower) && cmd !== lower) return cmd;
    }
    for (const cmd of EXIT_KEYWORDS) {
      if (cmd.startsWith(lower) && cmd !== lower) return cmd;
    }
    for (const cmd of CLIPBOARD_KEYWORDS) {
      if (cmd.startsWith(lower) && cmd !== lower) return cmd;
    }
    for (const cmd of NOTE_KEYWORDS) {
      if (cmd.startsWith(lower) && cmd !== lower) return cmd;
    }
    return null;
  }

  function showHint(type, text, fullText) {
    currentHint = { type, text, fullText: fullText || null };
    // Ghost text mirrors the input so hint follows right after it
    inputGhost.textContent = searchInput.value;
    inputHint.innerHTML = text;
  }

  function clearHint() {
    currentHint = null;
    inputGhost.textContent = '';
    inputHint.innerHTML = '';
  }

  function looksLikeExpression(keyword) {
    if (!keyword || !keyword.trim()) return false;
    const s = keyword.trim();
    return /^[0-9.\s+\-*/^()pi\s]+$/.test(s) || /\bsqrt\s*\(/i.test(s);
  }

  async function doSearch(keyword) {
    clearHint();

    // Calculator: show result inline in hint
    if (looksLikeExpression(keyword)) {
      try {
        const calcResult = await window.moeAPI.evaluateExpression(keyword);
        if (calcResult && calcResult.success) {
          showHint('calc', `<span class="hint-calc"> = ${escapeHtml(calcResult.display)}</span>`);
        }
      } catch (e) {}
    }

    // Command completion hint
    if (!looksLikeExpression(keyword) && keyword) {
      const completion = findCommandCompletion(keyword);
      if (completion) {
        showHint('command',
          `<span class="hint-ghost">${escapeHtml(completion.slice(keyword.length))}</span>`,
          completion
        );
      }
    }

    const clipboardQuery = parseClipboardQuery(keyword);
    if (clipboardQuery !== null) {
      resultMode = 'clipboard';
      results = await window.moeAPI.searchClipboardHistory(clipboardQuery);
      renderAndSelect();
      return;
    }

    const noteQuery = parseNoteQuery(keyword);
    if (noteQuery !== null) {
      resultMode = 'notes';
      results = await window.moeAPI.searchNotes(noteQuery);
      renderAndSelect();
      return;
    }

    resultMode = 'items';

    if (isManageHint(keyword)) {
      results = [];
      resultsEl.innerHTML = `
        <div class="result-item" style="cursor:pointer" id="manageHint">
          <div class="result-icon" style="background:rgba(74,108,247,0.2)">⚙️</div>
          <div class="result-info">
            <div class="result-title">打开管理窗口</div>
            <div class="result-path">按 Enter 打开收藏管理与设置</div>
          </div>
        </div>`;
      return;
    }

    if (isExitHint(keyword)) {
      results = [];
      resultsEl.innerHTML = `
        <div class="result-item" style="cursor:pointer" id="exitHint">
          <div class="result-icon" style="background:rgba(234,67,53,0.2)">🚪</div>
          <div class="result-info">
            <div class="result-title">退出应用</div>
            <div class="result-path">按 Enter 退出 moe</div>
          </div>
        </div>`;
      return;
    }

    results = await window.moeAPI.search(keyword);
    // Mix matching notes into results
    if (keyword) {
      try {
        const notes = await window.moeAPI.searchNotes(keyword);
        if (notes && notes.length > 0) {
          const noteItems = notes.map(n => ({
            ...n,
            type: 'note',
            title: n.title || firstLine(n.content) || n.content,
            path: n.title ? truncateText(compactText(n.content), 60) : '',
          }));
          results = results.concat(noteItems);
        }
      } catch (e) {}
    }
    renderAndSelect();
  }

  // --- Render ---

  function renderClipboardResults() {
    if (results.length === 0) {
      resultsEl.innerHTML = '<div class="no-results">无剪贴板历史</div>';
      resizeWindow(1);
      return;
    }

    const html = results.map((item, i) => {
      const title = truncateText(firstLine(item.content) || item.content, 80);
      const preview = truncateText(compactText(item.content), 120);

      return `
        <div class="result-item${i === selectedIndex ? ' selected' : ''}" data-index="${i}">
          <div class="result-icon clipboard">📋</div>
          <div class="result-info">
            <div class="result-title">${escapeHtml(title)}</div>
            <div class="result-path">${escapeHtml(preview)}</div>
          </div>
        </div>`;
    }).join('');

    resultsEl.innerHTML = html;
    resizeWindow(results.length);
  }

  function relativeTime(dateStr) {
    if (!dateStr) return '';
    const now = Date.now();
    const then = new Date(dateStr.replace(' ', 'T')).getTime();
    const diff = Math.floor((now - then) / 1000);
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + '分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + '小时前';
    if (diff < 604800) return Math.floor(diff / 86400) + '天前';
    return dateStr.slice(0, 10);
  }

  function renderNoteResults() {
    if (results.length === 0) {
      resultsEl.innerHTML = '<div class="no-results">无笔记</div>';
      return;
    }

    const html = results.map((item, i) => {
      const noteTitle = item.title && item.title.trim()
        ? item.title.trim()
        : firstLine(item.content) || item.content;
      const title = truncateText(noteTitle, 80);
      const preview = truncateText(compactText(item.content), 120);
      const time = relativeTime(item.created_at);

      return `
        <div class="result-item${i === selectedIndex ? ' selected' : ''}" data-index="${i}">
          <div class="result-icon note">📝</div>
          <div class="result-info">
            <div class="result-title">${escapeHtml(title)}</div>
            <div class="result-path">${escapeHtml(preview)} <span class="note-time">${time}</span></div>
          </div>
        </div>`;
    }).join('');

    resultsEl.innerHTML = html;
  }

  function renderAndSelect() {
    if (results.length > 0 && selectedIndex < 0) {
      selectedIndex = 0;
    } else if (results.length === 0) {
      selectedIndex = -1;
    }
    if (selectedIndex >= results.length) {
      selectedIndex = results.length - 1;
    }
    renderResults();
  }

  function renderResults() {
    if (resultMode === 'clipboard') {
      renderClipboardResults();
      return;
    }

    if (resultMode === 'notes') {
      renderNoteResults();
      return;
    }

    if (results.length === 0) {
      resultsEl.innerHTML = '<div class="no-results">无结果</div>';
      return;
    }

    const html = results.map((item, i) => {
      const icon = iconMap[item.type] || '📄';
      const tags = parseTags(item.tags);
      const tagsHtml = tags
        .map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
        .join('');

      return `
        <div class="result-item${i === selectedIndex ? ' selected' : ''}" data-index="${i}">
          <div class="result-icon ${escapeHtml(item.type || '')}">${icon}</div>
          <div class="result-info">
            <div class="result-title">${escapeHtml(item.title || '')}</div>
            <div class="result-path">${escapeHtml(truncatePath(item.path || item.url || ''))}</div>
          </div>
          ${tagsHtml ? `<div class="result-tags">${tagsHtml}</div>` : ''}
        </div>`;
    }).join('');

    resultsEl.innerHTML = html;
  }

  // --- Click-through ---

  const container = document.querySelector('.search-container');

  container.addEventListener('mouseenter', () => {
    window.moeAPI.setClickThrough(false);
  });

  container.addEventListener('mouseleave', () => {
    window.moeAPI.setClickThrough(true);
  });

  // Auto click-through when search hides
  window.moeAPI.onHide(() => {
    window.moeAPI.setClickThrough(true);
  });

  // --- Input handler ---

  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      doSearch(searchInput.value.trim());
    }, 150);
  });

  function copyTextAndHide(text) {
    navigator.clipboard.writeText(text || '');
    window.moeAPI.hide();
  }

  function activateResult(item) {
    if (!item) return;
    if (item.type === 'note' || resultMode === 'notes') {
      copyTextAndHide(item.content);
      return;
    }
    if (resultMode === 'clipboard') {
      window.moeAPI.copyClipboardHistoryItem(item.id);
      return;
    }
    window.moeAPI.launch(item);
  }

  function getSelectedResult() {
    if (selectedIndex >= 0 && selectedIndex < results.length) {
      return results[selectedIndex];
    }
    return results[0];
  }

  function activateSelectedResult() {
    activateResult(getSelectedResult());
  }

  // --- Keyboard navigation ---

  searchInput.addEventListener('keydown', async (e) => {
    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        window.moeAPI.hide();
        break;

      case 'ArrowDown':
        e.preventDefault();
        if (results.length > 0) {
          selectedIndex = selectedIndex < results.length - 1 ? selectedIndex + 1 : 0;
          renderAndSelect();
        }
        break;

      case 'ArrowUp':
        e.preventDefault();
        if (results.length > 0) {
          selectedIndex = selectedIndex > 0 ? selectedIndex - 1 : results.length - 1;
          renderAndSelect();
        }
        break;

      case 'Enter':
        e.preventDefault();
        const keyword = searchInput.value.trim();
        // If calc hint is showing, copy result to clipboard
        if (currentHint && currentHint.type === 'calc') {
          const match = inputHint.textContent.match(/=\s*(.+)/);
          if (match) {
            navigator.clipboard.writeText(match[1].trim());
            window.moeAPI.hide();
          }
          return;
        }
        if (isManageHint(keyword)) {
          window.moeAPI.openManage();
          return;
        }
        if (isExitHint(keyword)) {
          window.moeAPI.quitApp();
          return;
        }
        if (resultMode === 'notes') {
          const noteQuery = parseNoteQuery(keyword);
          if (noteQuery && noteQuery.trim()) {
            const pipeIdx = noteQuery.indexOf('|');
            let title = '', content = noteQuery.trim();
            if (pipeIdx >= 0) {
              title = noteQuery.slice(0, pipeIdx).trim();
              content = noteQuery.slice(pipeIdx + 1).trim();
            }
            await window.moeAPI.createNote({ title, content });
            searchInput.value = '>';
            doSearch('>');
            return;
          }
        }
        activateSelectedResult();
        break;

      case 'Tab':
        if (currentHint && currentHint.type === 'command' && currentHint.fullText) {
          e.preventDefault();
          searchInput.value = currentHint.fullText;
          doSearch(currentHint.fullText);
        }
        break;

      case 'Delete':
        if (resultMode === 'notes' && selectedIndex >= 0 && selectedIndex < results.length) {
          e.preventDefault();
          await window.moeAPI.deleteNote(results[selectedIndex].id);
          doSearch(searchInput.value.trim());
        }
        break;
    }
  });

  // --- Result click ---

  resultsEl.addEventListener('click', (e) => {
    if (document.getElementById('manageHint')) {
      window.moeAPI.openManage();
      return;
    }
    if (document.getElementById('exitHint')) {
      window.moeAPI.quitApp();
      return;
    }
    const item = e.target.closest('.result-item');
    if (!item) return;
    const idx = parseInt(item.dataset.index, 10);
    if (idx >= 0 && idx < results.length) {
      activateResult(results[idx]);
    }
  });

  // --- Focus event (re-open) ---

  window.moeAPI.onFocus(() => {
    searchInput.value = '';
    searchInput.focus();
    doSearch('');
  });

  // --- Init ---

  searchInput.focus();
  doSearch('');
})();
