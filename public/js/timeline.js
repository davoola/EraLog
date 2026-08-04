const contentEl = document.getElementById('content');
const profileIntroEl = document.getElementById('profileIntro');
const profileTextEl = document.getElementById('profileText');
const profileStatsEl = document.getElementById('profileStats');
const searchInput = document.getElementById('searchInput');
const searchResultsEl = document.getElementById('searchResults');

async function loadProfile(eras) {
  try {
    const res = await fetch('/api/profile');
    const data = res.ok ? await res.json() : null;
    const hasIntro = data && data.intro;

    if (hasIntro) {
      await renderMarkdownInto(profileTextEl, data.intro);
      profileTextEl.hidden = false;
    } else {
      // 没有 profile.md 就不显示这一块文字，只留头像和下面的统计栏，
      // 不向普通用户暴露"去哪个目录放什么文件"这类面向部署者的技术细节
      profileTextEl.hidden = true;
    }

    // 既没有简介文字、纪元也是空的话，整个简介区域（含头像）就没什么可显示的内容，
    // 干脆整块隐藏，避免出现"一个孤零零的金色光晕头像、周围一片空白"这种奇怪画面
    const hasAnything = Boolean(hasIntro) || eras.length > 0;
    profileIntroEl.hidden = !hasAnything;

    renderStats(eras);
  } catch {
    // 拿不到简介不影响时间轴本身的展示，静默跳过即可
  }
}

function renderStats(eras) {
  if (!eras.length) { profileStatsEl.hidden = true; return; }
  const totals = eras.reduce(
    (acc, e) => {
      acc.images += e.imageCount;
      acc.docs += e.attachmentCount;
      acc.videos += e.videoCount;
      return acc;
    },
    { images: 0, docs: 0, videos: 0 }
  );
  profileStatsEl.innerHTML = `
    <div class="stat-item"><span class="stat-num">${eras.length}</span><span class="stat-label">个纪元</span></div>
    <div class="stat-item"><span class="stat-num">${totals.images}</span><span class="stat-label">张图片</span></div>
    <div class="stat-item"><span class="stat-num">${totals.docs}</span><span class="stat-label">篇文档</span></div>
    <div class="stat-item"><span class="stat-num">${totals.videos}</span><span class="stat-label">个视频</span></div>
  `;
  profileStatsEl.hidden = false;
}

async function loadEras() {
  try {
    const res = await fetch('/api/eras');
    if (!res.ok) throw new Error('failed');
    const data = await res.json();
    const eras = data.eras || [];
    renderTimeline(eras);
    loadProfile(eras);
  } catch {
    contentEl.innerHTML = '<div class="empty-state">加载纪元失败，请刷新重试</div>';
  }
}

function renderTimeline(eras) {
  if (!eras.length) {
    contentEl.innerHTML = '<div class="empty-state">源目录下暂无纪元（一级子目录），请检查 .env 里的 SOURCE_DIR 配置</div>';
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'era-timeline fade-in';

  eras.forEach((era, idx) => {
    const node = document.createElement('a');
    node.className = 'era-node';
    node.href = `/browse.html?id=${encodeURIComponent(era.id)}`;

    const metaParts = [`🖼️ ${era.imageCount} 张图片`, `📄 ${era.attachmentCount} 篇文档`];
    if (era.videoCount > 0) metaParts.push(`🎬 ${era.videoCount} 个视频`);

    node.innerHTML = `
      <div class="era-node-icon">
        <span class="era-node-order">${idx + 1}</span>
        ${escapeHtml(era.icon)}
      </div>
      <div class="era-node-card">
        <div class="era-node-title">${escapeHtml(era.label)}</div>
        <div class="era-node-meta">
          ${metaParts.map((m) => `<span>${m}</span>`).join('')}
        </div>
      </div>
    `;
    wrap.appendChild(node);
  });

  contentEl.innerHTML = '';
  contentEl.appendChild(wrap);
}

// ---- 全站搜索：跨纪元模糊匹配图片/文档/视频文件名 ----
const TYPE_ICON = { image: '🖼️', document: '📚', video: '🎬' };
let searchDebounceTimer = null;

function highlightMatch(text, query) {
  if (!query) return escapeHtml(text);
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  let result = '';
  let cursor = 0;
  let idx = lowerText.indexOf(lowerQuery, cursor);
  while (idx !== -1) {
    result += escapeHtml(text.slice(cursor, idx));
    result += `<mark>${escapeHtml(text.slice(idx, idx + query.length))}</mark>`;
    cursor = idx + query.length;
    idx = lowerText.indexOf(lowerQuery, cursor);
  }
  result += escapeHtml(text.slice(cursor));
  return result;
}

// 每个搜索结果行右侧的直接操作入口：图片"查看"（开 lightbox）、文档"阅读"/"下载"、
// 视频"播放"（跳播放页）——减少"点进纪元页再自己找"这一层跳转。
function buildResultActions(r, index) {
  if (r.type === 'image') {
    return `<button type="button" class="search-action-btn" data-action="view-image" data-index="${index}">查看</button>`;
  }
  if (r.type === 'document') {
    const parts = [];
    if (r.readable) {
      parts.push(`<button type="button" class="search-action-btn" data-action="read-doc" data-index="${index}">阅读</button>`);
    }
    parts.push(`<a class="search-action-btn" href="${escapeAttr(r.downloadUrl)}" download>下载</a>`);
    return parts.join('');
  }
  if (r.type === 'video') {
    const params = new URLSearchParams({ id: r.id, name: r.name, era: r.eraId });
    if (r.captionId) params.set('caption', r.captionId);
    return `<a class="search-action-btn" href="/player.html?${params.toString()}">播放</a>`;
  }
  return '';
}

let lastSearchResults = [];

function renderSearchResults(results, total, query) {
  lastSearchResults = results;

  if (!query) {
    searchResultsEl.hidden = true;
    searchResultsEl.innerHTML = '';
    return;
  }
  if (!results.length) {
    searchResultsEl.innerHTML = '<div class="search-empty">没有找到匹配的文件</div>';
    searchResultsEl.hidden = false;
    return;
  }
  searchResultsEl.innerHTML = results.map((r, index) => `
    <div class="search-result-item">
      <a class="search-result-link" href="/browse.html?id=${encodeURIComponent(r.eraId)}">
        <span class="search-result-icon">${TYPE_ICON[r.type] || '📄'}</span>
        <span class="search-result-name">${highlightMatch(r.name, query)}</span>
        <span class="search-result-era">${escapeHtml(r.eraIcon)} ${escapeHtml(r.eraLabel)}</span>
      </a>
      <span class="search-result-actions">${buildResultActions(r, index)}</span>
    </div>
  `).join('') + (total > results.length ? `<div class="search-more">还有 ${total - results.length} 个结果，请输入更精确的关键词</div>` : '');
  searchResultsEl.hidden = false;
}

searchResultsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.search-action-btn');
  if (!btn) return;
  const index = parseInt(btn.dataset.index, 10);
  const r = lastSearchResults[index];
  if (!r) return;

  if (btn.dataset.action === 'view-image') {
    e.preventDefault();
    Lightbox.open([{ url: r.url, caption: r.name }], 0);
  } else if (btn.dataset.action === 'read-doc') {
    e.preventDefault();
    openMarkdownReader({ name: r.name, readUrl: r.readUrl });
  }
});

async function runSearch(query) {
  if (!query.trim()) {
    renderSearchResults([], 0, '');
    return;
  }
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const data = res.ok ? await res.json() : { results: [], total: 0 };
    renderSearchResults(data.results || [], data.total || 0, query);
  } catch {
    renderSearchResults([], 0, query);
  }
}

searchInput.addEventListener('input', () => {
  clearTimeout(searchDebounceTimer);
  const q = searchInput.value;
  searchDebounceTimer = setTimeout(() => runSearch(q), 250);
});

document.addEventListener('click', (e) => {
  if (!document.getElementById('siteSearch').contains(e.target)) {
    searchResultsEl.hidden = true;
  }
});

loadEras();
