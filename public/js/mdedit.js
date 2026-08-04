const saveStatus = document.getElementById('saveStatus');
const tutorialBtn = document.getElementById('tutorialBtn');
const saveBtn = document.getElementById('saveBtn');
const editorLogoutLink = document.getElementById('editorLogoutLink');

const newDocBtn = document.getElementById('newDocBtn');
const newFolderBtn = document.getElementById('newFolderBtn');
const breadcrumbEl = document.getElementById('mdeditBreadcrumb');
const fileListEl = document.getElementById('mdeditFileList');

const toolbarEl = document.getElementById('mdeditToolbar');
const textarea = document.getElementById('mdeditTextarea');
const previewBody = document.getElementById('mdeditPreviewBody');

const sidebarEl = document.getElementById('mdeditSidebar');
const sidebarCollapseBtn = document.getElementById('sidebarCollapseBtn');
const sidebarExpandBtn = document.getElementById('sidebarExpandBtn');

const viewModeButtonsEl = document.getElementById('viewModeButtons');
const editorThemeToggle = document.getElementById('editorThemeToggle');
const panesEl = document.getElementById('mdeditPanes');
const editorPaneEl = document.getElementById('editorPane');
const previewPaneEl = document.getElementById('previewPane');
const resizeHandleEl = document.getElementById('resizeHandle');

let currentDirPath = '';
let currentFilePath = null; // null = 还没保存过的新文档（或教程），不是 SOURCE_DIR 里的真实文件
let isDirty = false;
let previewDebounceTimer = null;

// ---- 状态展示 ----
function setStatus(text, isTransient) {
  saveStatus.textContent = text;
  if (isTransient) {
    setTimeout(() => {
      if (saveStatus.textContent === text) saveStatus.textContent = describeCurrentFile();
    }, 2000);
  }
}

function describeCurrentFile() {
  if (currentFilePath) return currentFilePath + (isDirty ? '（未保存）' : '');
  return isDirty ? '未命名文档（未保存）' : '未命名文档';
}

function markDirty() {
  isDirty = true;
  saveStatus.textContent = describeCurrentFile();
}

function markClean() {
  isDirty = false;
  saveStatus.textContent = describeCurrentFile();
}

// ---- 实时预览 ----
function schedulePreviewUpdate() {
  clearTimeout(previewDebounceTimer);
  previewDebounceTimer = setTimeout(() => {
    renderMarkdownInto(previewBody, textarea.value);
  }, 300);
}

textarea.addEventListener('input', () => {
  markDirty();
  schedulePreviewUpdate();
});

// ---- 目录树 / 文件列表 ----
async function loadTree(dirPath) {
  currentDirPath = dirPath;
  fileListEl.innerHTML = '<div class="empty-state">正在加载...</div>';
  try {
    const res = await fetch(`/api/mdedit/tree?path=${encodeURIComponent(dirPath)}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      fileListEl.innerHTML = `<div class="empty-state">${escapeHtml(data.error || '加载失败')}</div>`;
      return;
    }
    const data = await res.json();
    renderBreadcrumb(data.breadcrumb);
    renderFileList(data.folders, data.files);
  } catch {
    fileListEl.innerHTML = '<div class="empty-state">加载失败，请刷新重试</div>';
  }
}

function renderBreadcrumb(breadcrumb) {
  const parts = ['<a href="#" data-path="">🏠 根目录</a>'];
  breadcrumb.forEach((c) => {
    parts.push('<span class="crumb-sep">›</span>');
    parts.push(`<a href="#" data-path="${escapeAttr(c.path)}">${escapeHtml(c.name)}</a>`);
  });
  breadcrumbEl.innerHTML = parts.join(' ');
  breadcrumbEl.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      loadTree(a.dataset.path);
    });
  });
}

function renderFileList(folders, files) {
  if (!folders.length && !files.length) {
    fileListEl.innerHTML = '<div class="empty-state">这个文件夹是空的</div>';
    return;
  }

  fileListEl.innerHTML = '';

  folders.forEach((f) => {
    const row = document.createElement('div');
    row.className = 'mdedit-file-row mdedit-folder-row';
    row.innerHTML = `<span class="mdedit-file-icon">📁</span><span class="mdedit-file-name">${escapeHtml(f.name)}</span>`;
    row.addEventListener('click', () => loadTree(f.path));
    fileListEl.appendChild(row);
  });

  files.forEach((f) => {
    const row = document.createElement('div');
    row.className = 'mdedit-file-row';
    if (f.path === currentFilePath) row.classList.add('active');
    row.innerHTML = `
      <span class="mdedit-file-icon">📄</span>
      <span class="mdedit-file-name" title="${escapeAttr(f.name)}">${escapeHtml(f.name)}</span>
      <span class="mdedit-file-actions">
        <button type="button" class="mdedit-icon-btn" data-action="rename" title="重命名">✎</button>
        <button type="button" class="mdedit-icon-btn" data-action="delete" title="删除">🗑</button>
      </span>
    `;
    row.querySelector('.mdedit-file-name').addEventListener('click', () => openFile(f.path));
    row.querySelector('[data-action="rename"]').addEventListener('click', (e) => {
      e.stopPropagation();
      renameFile(f.path, f.name);
    });
    row.querySelector('[data-action="delete"]').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteFile(f.path, f.name);
    });
    fileListEl.appendChild(row);
  });
}

// ---- 打开 / 新建 / 保存 / 删除 / 重命名 ----
function confirmDiscardIfDirty() {
  if (!isDirty) return true;
  return window.confirm('当前文档还没保存，确定要放弃这些修改吗？');
}

async function openFile(relPath) {
  if (!confirmDiscardIfDirty()) return;
  try {
    const res = await fetch(`/api/mdedit/file?path=${encodeURIComponent(relPath)}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      window.alert(data.error || '打开文档失败');
      return;
    }
    const data = await res.json();
    currentFilePath = relPath;
    textarea.value = data.content;
    markClean();
    schedulePreviewUpdate();
    loadTree(currentDirPath); // 刷新列表，高亮当前打开的文件
  } catch {
    window.alert('打开文档失败，请检查网络后重试');
  }
}

function newDoc() {
  if (!confirmDiscardIfDirty()) return;
  currentFilePath = null;
  textarea.value = '# 新文档\n\n';
  markDirty();
  schedulePreviewUpdate();
  textarea.focus();
}

async function saveDoc() {
  let targetPath = currentFilePath;

  if (!targetPath) {
    const input = window.prompt('文件名（会保存到当前浏览的文件夹里）：', '未命名文档.md');
    if (!input) return;
    let name = input.trim();
    if (!name) return;
    if (!name.toLowerCase().endsWith('.md')) name += '.md';
    targetPath = currentDirPath ? `${currentDirPath}/${name}` : name;
  }

  setStatus('正在保存...');
  try {
    const res = await fetch('/api/mdedit/file', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: targetPath, content: textarea.value }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      window.alert(data.error || '保存失败');
      setStatus(describeCurrentFile());
      return;
    }
    currentFilePath = targetPath;
    markClean();
    setStatus('已保存 ✓', true);
    loadTree(currentDirPath);
  } catch {
    window.alert('保存失败，请检查网络后重试');
    setStatus(describeCurrentFile());
  }
}

async function deleteFile(relPath, name) {
  if (!window.confirm(`确定删除《${name}》吗？此操作不可恢复。`)) return;
  try {
    const res = await fetch(`/api/mdedit/file?path=${encodeURIComponent(relPath)}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      window.alert(data.error || '删除失败');
      return;
    }
    if (relPath === currentFilePath) {
      currentFilePath = null;
      textarea.value = '';
      previewBody.innerHTML = '';
      markClean();
    }
    loadTree(currentDirPath);
  } catch {
    window.alert('删除失败，请检查网络后重试');
  }
}

async function renameFile(relPath, name) {
  const input = window.prompt('新文件名：', name);
  if (!input) return;
  let newName = input.trim();
  if (!newName) return;
  if (!newName.toLowerCase().endsWith('.md')) newName += '.md';
  if (newName === name) return;

  const folder = relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/')) : '';
  const newPath = folder ? `${folder}/${newName}` : newName;

  try {
    const res = await fetch('/api/mdedit/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oldPath: relPath, newPath }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      window.alert(data.error || '重命名失败');
      return;
    }
    if (relPath === currentFilePath) {
      currentFilePath = newPath;
      setStatus(describeCurrentFile());
    }
    loadTree(currentDirPath);
  } catch {
    window.alert('重命名失败，请检查网络后重试');
  }
}

async function newFolder() {
  const input = window.prompt('新文件夹名称：');
  if (!input) return;
  const name = input.trim();
  if (!name) return;

  try {
    const res = await fetch('/api/mdedit/folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: currentDirPath, name }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      window.alert(data.error || '创建文件夹失败');
      return;
    }
    loadTree(currentDirPath);
  } catch {
    window.alert('创建文件夹失败，请检查网络后重试');
  }
}

// ---- 教程 ----
async function openTutorial() {
  if (!confirmDiscardIfDirty()) return;
  try {
    const res = await fetch('/mdedit-tutorial.md');
    const text = await res.text();
    currentFilePath = null;
    textarea.value = text;
    markDirty(); // 提示"未保存"，引导用户明白这只是示例，真想留就手动保存一份
    schedulePreviewUpdate();
  } catch {
    window.alert('教程加载失败，请检查网络后重试');
  }
}

// ---- 工具栏：在光标处插入/包裹 Markdown 片段 ----
const TOOLBAR_SNIPPETS = {
  bold: { before: '**', after: '**', placeholder: '粗体文字' },
  italic: { before: '*', after: '*', placeholder: '斜体文字' },
  strike: { before: '~~', after: '~~', placeholder: '删除线文字' },
  h1: { before: '# ', after: '', placeholder: '标题', linePrefix: true },
  h2: { before: '## ', after: '', placeholder: '二级标题', linePrefix: true },
  ul: { before: '- ', after: '', placeholder: '列表项', linePrefix: true },
  ol: { before: '1. ', after: '', placeholder: '列表项', linePrefix: true },
  task: { before: '- [ ] ', after: '', placeholder: '待办事项', linePrefix: true },
  quote: { before: '> ', after: '', placeholder: '引用文字', linePrefix: true },
  link: { before: '[', after: '](https://)', placeholder: '链接文字' },
  image: { before: '![', after: '](图片链接)', placeholder: '图片描述' },
  code: { before: '`', after: '`', placeholder: 'code' },
  codeblock: { before: '```\n', after: '\n```', placeholder: '代码' },
  math: { before: '$', after: '$', placeholder: 'E=mc^2' },
  mermaid: { before: '```mermaid\ngraph TD\n', after: '\n```', placeholder: '    A[开始] --> B[结束]' },
  table: {
    insertOnly: '| 表头1 | 表头2 |\n| --- | --- |\n| 内容1 | 内容2 |\n',
  },
  details: {
    insertOnly: '<details>\n<summary>点击这里展开折叠内容</summary>\n\n这里是折叠起来的详细内容。\n\n</details>\n',
  },
  'admonition-tip': {
    before: '::: tip\n',
    after: '\n:::',
    placeholder: '这里写提示内容',
  },
  'admonition-warning': {
    before: '::: warning\n',
    after: '\n:::',
    placeholder: '这里写警告内容',
  },
  footnote: {
    // 脚注引用 + 定义要插在两个不同的地方（正文里一个角标 + 文末一行定义），
    // 用专门的函数处理，不走通用的 before/after 包裹逻辑。
    custom: 'footnote',
  },
  emoji: {
    before: ':',
    after: ':',
    placeholder: 'smile',
  },
};

function insertFootnote() {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const value = textarea.value;

  // 脚注编号：数一下已经用了多少个 [^数字] 引用，取下一个没用过的数字，
  // 避免每次都固定插 [^1] 导致重复 id
  const used = new Set();
  const re = /\[\^(\d+)\]/g;
  let m;
  while ((m = re.exec(value)) !== null) used.add(parseInt(m[1], 10));
  let n = 1;
  while (used.has(n)) n += 1;

  const ref = `[^${n}]`;
  const withRef = value.slice(0, start) + ref + value.slice(end);
  const definition = `\n\n[^${n}]: 脚注内容`;
  const finalText = withRef + definition;

  textarea.value = finalText;
  textarea.focus();
  const cursorPos = start + ref.length;
  textarea.setSelectionRange(cursorPos, cursorPos);

  markDirty();
  schedulePreviewUpdate();
}

function insertSnippet(action) {
  const spec = TOOLBAR_SNIPPETS[action];
  if (!spec) return;

  if (spec.custom === 'footnote') {
    insertFootnote();
    return;
  }

  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const value = textarea.value;
  const selected = value.slice(start, end);

  let insertText;
  let cursorStart;
  let cursorEnd;

  if (spec.insertOnly) {
    insertText = spec.insertOnly;
    cursorStart = start + insertText.length;
    cursorEnd = cursorStart;
  } else {
    const text = selected || spec.placeholder;
    insertText = `${spec.before}${text}${spec.after}`;
    if (selected) {
      cursorStart = start + insertText.length;
      cursorEnd = cursorStart;
    } else {
      cursorStart = start + spec.before.length;
      cursorEnd = cursorStart + spec.placeholder.length;
    }
  }

  textarea.value = value.slice(0, start) + insertText + value.slice(end);
  textarea.focus();
  textarea.setSelectionRange(cursorStart, cursorEnd);

  markDirty();
  schedulePreviewUpdate();
}

toolbarEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  insertSnippet(btn.dataset.action);
});

// ---- 顶部按钮 / 快捷键 ----
newDocBtn.addEventListener('click', newDoc);
newFolderBtn.addEventListener('click', newFolder);
saveBtn.addEventListener('click', saveDoc);
tutorialBtn.addEventListener('click', openTutorial);

document.addEventListener('keydown', (e) => {
  const isSaveShortcut = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's';
  if (isSaveShortcut) {
    e.preventDefault();
    saveDoc();
  }
});

window.addEventListener('beforeunload', (e) => {
  if (!isDirty) return;
  e.preventDefault();
  e.returnValue = '';
});

// 编辑器有自己独立的登录会话（和站点整体的登录是两回事），退出编辑器只清编辑器自己的
// Cookie，不影响你在站点其它页面的登录状态。
(window.ERALOG_CONFIG_READY || Promise.resolve({})).then((config) => {
  if (config && config.mdeditAuthEnabled) {
    editorLogoutLink.hidden = false;
    editorLogoutLink.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        await fetch('/api/mdedit-auth/logout', { method: 'POST' });
      } catch {
        // 就算请求失败也直接跳编辑器登录页
      }
      window.location.href = '/mdedit-login.html';
    });
  }
});

// ---- 视图模式：仅编辑 / 左右分栏 / 仅预览 ----
// 记住用户的选择（localStorage），下次打开编辑器还是上次那个模式
const VIEW_MODE_KEY = 'eralog_mdedit_view_mode';

function applyViewMode(mode) {
  panesEl.classList.remove('mode-edit', 'mode-split', 'mode-preview');
  panesEl.classList.add(`mode-${mode}`);
  resizeHandleEl.hidden = mode !== 'split';

  viewModeButtonsEl.querySelectorAll('.mdedit-view-mode-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // localStorage 不可用（隐私模式等）就不记住了，不影响当前这次使用
  }
}

viewModeButtonsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.mdedit-view-mode-btn');
  if (!btn) return;
  applyViewMode(btn.dataset.mode);
});

let initialViewMode = 'split';
try {
  const saved = localStorage.getItem(VIEW_MODE_KEY);
  if (saved === 'edit' || saved === 'split' || saved === 'preview') initialViewMode = saved;
} catch {
  // 忽略，用默认值
}
applyViewMode(initialViewMode);

// ---- 编辑器自己的浅色/深色主题（和站点整体的 THEME 配置是两回事，只影响编辑器页面本身）----
const EDITOR_THEME_KEY = 'eralog_mdedit_theme';

function applyEditorTheme(theme) {
  document.body.setAttribute('data-mdedit-theme', theme);
  editorThemeToggle.textContent = theme === 'light' ? '☀️' : '🌙';
  try {
    localStorage.setItem(EDITOR_THEME_KEY, theme);
  } catch {
    // 忽略
  }
}

editorThemeToggle.addEventListener('click', () => {
  const current = document.body.getAttribute('data-mdedit-theme') === 'light' ? 'light' : 'dark';
  applyEditorTheme(current === 'light' ? 'dark' : 'light');
});

let initialEditorTheme = 'dark';
try {
  const saved = localStorage.getItem(EDITOR_THEME_KEY);
  if (saved === 'light' || saved === 'dark') initialEditorTheme = saved;
} catch {
  // 忽略，用默认值
}
applyEditorTheme(initialEditorTheme);

// ---- 左右分栏时，中间分割线可以拖动调整编辑区/预览区的宽度比例 ----
const SPLIT_RATIO_KEY = 'eralog_mdedit_split_ratio';

function applySplitRatio(ratio) {
  const clamped = Math.min(0.8, Math.max(0.2, ratio));
  editorPaneEl.style.flex = `${clamped} 1 0%`;
  previewPaneEl.style.flex = `${1 - clamped} 1 0%`;
}

let initialSplitRatio = 0.5;
try {
  const saved = parseFloat(localStorage.getItem(SPLIT_RATIO_KEY));
  if (Number.isFinite(saved) && saved > 0 && saved < 1) initialSplitRatio = saved;
} catch {
  // 忽略，用默认值
}
applySplitRatio(initialSplitRatio);

let resizing = false;
resizeHandleEl.addEventListener('mousedown', (e) => {
  resizing = true;
  e.preventDefault();
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
});

document.addEventListener('mousemove', (e) => {
  if (!resizing) return;
  const rect = panesEl.getBoundingClientRect();
  const ratio = (e.clientX - rect.left) / rect.width;
  applySplitRatio(ratio);
});

document.addEventListener('mouseup', () => {
  if (!resizing) return;
  resizing = false;
  document.body.style.cursor = '';
  document.body.style.userSelect = '';
  try {
    const currentRatio = parseFloat(editorPaneEl.style.flex) || 0.5;
    localStorage.setItem(SPLIT_RATIO_KEY, String(currentRatio));
  } catch {
    // 忽略
  }
});

// 触屏设备（平板）用 touch 事件实现同样的拖动
resizeHandleEl.addEventListener('touchstart', () => { resizing = true; }, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!resizing || !e.touches[0]) return;
  const rect = panesEl.getBoundingClientRect();
  const ratio = (e.touches[0].clientX - rect.left) / rect.width;
  applySplitRatio(ratio);
}, { passive: true });
document.addEventListener('touchend', () => { resizing = false; });

// ---- 左侧文档列表可以收起，给编辑区/预览区腾地方 ----
const SIDEBAR_COLLAPSED_KEY = 'eralog_mdedit_sidebar_collapsed';

function applySidebarCollapsed(collapsed) {
  sidebarEl.hidden = collapsed;
  sidebarExpandBtn.hidden = !collapsed;
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // 忽略
  }
}

sidebarCollapseBtn.addEventListener('click', () => applySidebarCollapsed(true));
sidebarExpandBtn.addEventListener('click', () => applySidebarCollapsed(false));

let initialSidebarCollapsed = false;
try {
  initialSidebarCollapsed = localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
} catch {
  // 忽略
}
applySidebarCollapsed(initialSidebarCollapsed);

loadTree('');
setStatus(describeCurrentFile());
