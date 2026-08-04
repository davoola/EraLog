// Markdown 在线阅读弹层：browse.html / attachments.html 共用。
// 依赖页面里存在这一套固定 id 的 HTML 结构（见 browse.html 里的 .md-reader），
// 以及 lightbox.js 之前已经加载的 escapeHtml、markdownRender.js 里的 renderMarkdownInto。

const FILE_ICON_MAP = {
  md: { label: 'MD', color: '#6a7280' },
  pdf: { label: 'PDF', color: '#c0392b' },
  doc: { label: 'DOC', color: '#2b579a' },
  docx: { label: 'DOC', color: '#2b579a' },
  xls: { label: 'XLS', color: '#217346' },
  xlsx: { label: 'XLS', color: '#217346' },
  ppt: { label: 'PPT', color: '#d35230' },
  pptx: { label: 'PPT', color: '#d35230' },
  txt: { label: 'TXT', color: '#6a7280' },
  zip: { label: 'ZIP', color: '#8a6d3b' },
  rar: { label: 'RAR', color: '#8a6d3b' },
  '7z': { label: '7Z', color: '#8a6d3b' },
};

function fileIconSvg(ext) {
  const info = FILE_ICON_MAP[ext] || { label: ext.toUpperCase().slice(0, 3), color: '#6a7280' };
  return `<svg viewBox="0 0 32 32" width="28" height="28" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M7 2h13l6 6v22a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="${info.color}"/>
    <path d="M20 2v6h6" fill="rgba(255,255,255,0.55)"/>
    <text x="16" y="23" font-size="8" font-family="Arial, sans-serif" font-weight="700" fill="#fff" text-anchor="middle">${info.label}</text>
  </svg>`;
}

const mdReaderEl = document.getElementById('mdReader');
const mdReaderTitleEl = document.getElementById('mdReaderTitle');
const mdReaderBodyEl = document.getElementById('mdReaderBody');
const mdReaderCloseBtn = document.getElementById('mdReaderClose');

async function openMarkdownReader(file) {
  mdReaderTitleEl.textContent = file.name;
  mdReaderBodyEl.innerHTML = '<p class="md-p">正在加载...</p>';
  mdReaderEl.hidden = false;
  document.body.style.overflow = 'hidden';

  try {
    const res = await fetch(file.readUrl);
    const data = await res.json();
    if (!res.ok) {
      mdReaderBodyEl.innerHTML = `<p class="md-p">${escapeHtml(data.error || '加载失败')}</p>`;
      return;
    }
    await renderMarkdownInto(mdReaderBodyEl, data.content);
  } catch {
    mdReaderBodyEl.innerHTML = '<p class="md-p">加载失败，请检查网络后重试</p>';
  }
}

function closeMarkdownReader() {
  mdReaderEl.hidden = true;
  mdReaderBodyEl.innerHTML = '';
  document.body.style.overflow = '';
}

mdReaderCloseBtn.addEventListener('click', closeMarkdownReader);
mdReaderEl.addEventListener('click', (e) => {
  if (e.target === mdReaderEl) closeMarkdownReader();
});
document.addEventListener('keydown', (e) => {
  if (!mdReaderEl.hidden && e.key === 'Escape') closeMarkdownReader();
});

// 渲染一份"附件列表"：browse.html 首屏精简版 / attachments.html 全部列表复用同一个函数
function buildAttachmentRow(f) {
  const ext = (f.name.split('.').pop() || '').toLowerCase();

  const row = document.createElement('div');
  row.className = 'attachment-item';

  const icon = document.createElement('span');
  icon.className = 'attachment-icon';
  icon.innerHTML = fileIconSvg(ext);

  const info = document.createElement('div');
  info.className = 'attachment-info';

  const nameEl = document.createElement('div');
  nameEl.className = 'attachment-name';
  nameEl.textContent = f.name;
  nameEl.title = f.name;

  const sizeEl = document.createElement('div');
  sizeEl.className = 'attachment-size';
  sizeEl.textContent = formatSize(f.sizeBytes);

  info.appendChild(nameEl);
  info.appendChild(sizeEl);

  row.appendChild(icon);
  row.appendChild(info);

  if (f.readable) {
    const readBtn = document.createElement('button');
    readBtn.type = 'button';
    readBtn.className = 'attachment-read';
    readBtn.textContent = '阅读';
    readBtn.addEventListener('click', () => openMarkdownReader(f));
    row.appendChild(readBtn);
  }

  const link = document.createElement('a');
  link.className = 'attachment-download';
  link.href = f.downloadUrl;
  link.download = f.name;
  link.textContent = '下载';
  row.appendChild(link);

  return row;
}

function renderAttachmentListInto(container, files) {
  container.innerHTML = '';
  files.forEach((f) => {
    container.appendChild(buildAttachmentRow(f));
  });
}

// 全量文档列表（attachments.html）用的分批渲染版本，文档很多时避免一次性生成几百个 DOM 节点
function renderAttachmentListBatched(container, files, batchSize) {
  container.innerHTML = '';
  renderInBatches(container, files, batchSize, (f) => {
    container.appendChild(buildAttachmentRow(f));
  });
}
