/* global moeAPI */

// ── Helpers ──────────────────────────────────────────────────────────

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseTags(str) {
  if (!str || !str.trim()) return [];
  try {
    const parsed = JSON.parse(str);
    return Array.isArray(parsed) ? parsed : str.split(',').map(t => t.trim()).filter(Boolean);
  } catch {
    return str.split(',').map(t => t.trim()).filter(Boolean);
  }
}

// ── State ────────────────────────────────────────────────────────────

let allItems = [];
let editingId = null;

// ── Navigation ───────────────────────────────────────────────────────

function initNav() {
  const navItems = document.querySelectorAll('.nav-item');
  const pages = document.querySelectorAll('.page');

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const target = item.dataset.page;
      navItems.forEach(n => n.classList.remove('active'));
      item.classList.add('active');
      pages.forEach(p => p.classList.remove('active'));
      const page = document.getElementById('page-' + target);
      if (page) page.classList.add('active');
      if (target === 'settings') loadHotkeySetting();
    });
  });
}

// ── Bookmarks Page ───────────────────────────────────────────────────

function initBookmarksPage() {
  document.getElementById('filterType').addEventListener('change', renderItems);
  document.getElementById('filterTag').addEventListener('change', renderItems);
  document.getElementById('btnAdd').addEventListener('click', () => openEditDialog(null));
}

async function loadItems() {
  allItems = await moeAPI.getAllItems();
  loadTagFilter();
  renderItems();
}

async function loadTagFilter() {
  const tags = await moeAPI.getAllTags();
  const select = document.getElementById('filterTag');
  const current = select.value;
  select.innerHTML = '<option value="">全部标签</option>';
  tags.forEach(tag => {
    const opt = document.createElement('option');
    opt.value = tag;
    opt.textContent = tag;
    select.appendChild(opt);
  });
  select.value = current;
}

function renderItems() {
  const typeFilter = document.getElementById('filterType').value;
  const tagFilter = document.getElementById('filterTag').value;

  let filtered = allItems;
  if (typeFilter) {
    filtered = filtered.filter(item => item.type === typeFilter);
  }
  if (tagFilter) {
    filtered = filtered.filter(item => {
      const tags = parseTags(item.tags);
      return tags.includes(tagFilter);
    });
  }

  const list = document.getElementById('itemList');
  if (filtered.length === 0) {
    list.innerHTML = '<div style="color:rgba(255,255,255,0.25);text-align:center;padding:40px 0;">暂无数据</div>';
    return;
  }

  const iconMap = { url: '\u{1F310}', folder: '\u{1F4C1}', app: '⚡' };

  list.innerHTML = filtered.map(item => {
    const icon = iconMap[item.type] || '\u{1F4C4}';
    const tags = parseTags(item.tags);
    const tagHtml = tags.map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('');
    return `
      <div class="item-row">
        <span class="item-type-icon">${icon}</span>
        <div class="item-details">
          <div class="item-title">${escapeHtml(item.title)}</div>
          <div class="item-url">${escapeHtml(item.url)}</div>
        </div>
        <div class="item-tags">${tagHtml}</div>
        <div class="item-actions">
          <button class="btn btn-sm" data-edit="${item.id}">编辑</button>
          <button class="btn btn-sm btn-danger" data-delete="${item.id}">删除</button>
        </div>
      </div>`;
  }).join('');

  list.querySelectorAll('[data-edit]').forEach(btn => {
    btn.addEventListener('click', () => openEditDialog(btn.dataset.edit));
  });
  list.querySelectorAll('[data-delete]').forEach(btn => {
    btn.addEventListener('click', () => deleteItem(btn.dataset.delete));
  });
}

async function deleteItem(id) {
  await moeAPI.deleteItem(id);
  loadItems();
}

// ── Edit Dialog ──────────────────────────────────────────────────────

function initEditDialog() {
  document.getElementById('editType').addEventListener('change', onTypeChange);
  document.getElementById('btnBrowse').addEventListener('click', onBrowse);
  document.getElementById('btnCancel').addEventListener('click', closeEditDialog);
  document.getElementById('btnSave').addEventListener('click', saveItem);

  // Close on overlay click
  document.getElementById('editDialog').addEventListener('click', (e) => {
    if (e.target.id === 'editDialog') closeEditDialog();
  });
}

async function openEditDialog(id) {
  editingId = id;
  const dialog = document.getElementById('editDialog');
  const title = document.getElementById('dialogTitle');
  const typeEl = document.getElementById('editType');
  const titleEl = document.getElementById('editTitle');
  const urlEl = document.getElementById('editUrl');
  const tagsEl = document.getElementById('editTags');

  if (id) {
    const item = await moeAPI.getItemById(id);
    if (!item) return;
    title.textContent = '编辑收藏';
    typeEl.value = item.type;
    titleEl.value = item.title || '';
    urlEl.value = item.url || '';
    tagsEl.value = Array.isArray(item.tags) ? item.tags.join(', ') : item.tags || '';
  } else {
    title.textContent = '添加收藏';
    typeEl.value = 'url';
    titleEl.value = '';
    urlEl.value = '';
    tagsEl.value = '';
  }

  onTypeChange();
  dialog.style.display = 'flex';
}

function closeEditDialog() {
  document.getElementById('editDialog').style.display = 'none';
  editingId = null;
}

function onTypeChange() {
  const type = document.getElementById('editType').value;
  const urlEl = document.getElementById('editUrl');
  const btnBrowse = document.getElementById('btnBrowse');

  if (type === 'url') {
    urlEl.placeholder = 'https://...';
    btnBrowse.style.display = 'none';
  } else if (type === 'folder') {
    urlEl.placeholder = '文件夹路径';
    btnBrowse.style.display = 'inline-block';
  } else if (type === 'app') {
    urlEl.placeholder = '程序路径';
    btnBrowse.style.display = 'inline-block';
  }
}

async function onBrowse() {
  const type = document.getElementById('editType').value;
  let result;
  if (type === 'folder') {
    result = await moeAPI.openFolderDialog();
  } else {
    result = await moeAPI.openFileDialog([{ name: '可执行文件', extensions: ['exe', 'lnk', 'bat'] }]);
  }
  if (result && result.filePaths && result.filePaths.length > 0) {
    document.getElementById('editUrl').value = result.filePaths[0];
  }
}

async function saveItem() {
  const type = document.getElementById('editType').value;
  const title = document.getElementById('editTitle').value.trim();
  const url = document.getElementById('editUrl').value.trim();
  const tags = document.getElementById('editTags').value.trim();

  if (!title) {
    document.getElementById('editTitle').focus();
    return;
  }

  const data = { type, title, url, tags };

  if (editingId) {
    await moeAPI.updateItem(editingId, data);
  } else {
    await moeAPI.createItem(data);
  }

  closeEditDialog();
  loadItems();
}

// ── Settings Page ────────────────────────────────────────────────────

function initSettingsPage() {
  const hotkeyInput = document.getElementById('hotkeyInput');
  const btnReset = document.getElementById('btnResetHotkey');
  let recording = false;

  hotkeyInput.addEventListener('mousedown', (e) => {
    e.preventDefault();
    recording = true;
    hotkeyInput.value = '';
    hotkeyInput.placeholder = '请按下快捷键组合...';
    hotkeyInput.style.borderColor = '#4a6cf7';
    hotkeyInput.focus();
  });

  hotkeyInput.addEventListener('blur', () => {
    if (!recording) return;
    recording = false;
    hotkeyInput.style.borderColor = '';
    hotkeyInput.placeholder = '点击此处录入新快捷键';
    loadHotkeySetting();
  });

  hotkeyInput.addEventListener('keydown', async (e) => {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();

    const parts = [];
    if (e.ctrlKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');
    if (e.metaKey) parts.push('Super');

    const keyMap = {
      ' ': 'Space',
      ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
    };
    const keyName = keyMap[e.key] || (e.key.length === 1 ? e.key.toUpperCase() : e.key);

    if (!['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
      parts.push(keyName);
    }

    if (parts.length < 2) return;

    const accelerator = parts.join('+');
    const success = await moeAPI.setHotkey(accelerator);
    if (success) {
      hotkeyInput.value = accelerator;
      recording = false;
      hotkeyInput.style.borderColor = '';
      hotkeyInput.blur();
    } else {
      hotkeyInput.value = '注册失败，请重试';
      setTimeout(() => {
        hotkeyInput.value = '';
        hotkeyInput.placeholder = '请按下快捷键组合...';
      }, 1500);
    }
  });

  btnReset.addEventListener('click', async () => {
    await moeAPI.setHotkey('Alt+Space');
    loadHotkeySetting();
  });

  loadHotkeySetting();
  loadAutoStartSetting();
}

async function loadHotkeySetting() {
  try {
    const settings = await moeAPI.getSettings();
    document.getElementById('hotkeyInput').value = settings.hotkey || '';
  } catch {
    document.getElementById('hotkeyInput').value = '';
  }
}

function loadAutoStartSetting() {
  const toggle = document.getElementById('autoStartToggle');
  moeAPI.getAutoStart().then(enabled => {
    toggle.checked = !!enabled;
  }).catch(() => {});
  toggle.addEventListener('change', async () => {
    try {
      await moeAPI.setAutoStart(toggle.checked);
    } catch {
      toggle.checked = !toggle.checked;
    }
  });
}

// ── Init ─────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  initNav();
  initBookmarksPage();
  initEditDialog();
  initSettingsPage();
  loadItems();
});
