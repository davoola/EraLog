const eraId = getQueryParam('id');

const contentEl = document.getElementById('content');
const breadcrumbEl = document.getElementById('breadcrumb');
const skeletonTitleRow = document.getElementById('skeletonTitleRow');
const pageTitleRow = document.getElementById('pageTitleRow');
const pageTitleIcon = document.getElementById('pageTitleIcon');
const pageTitleText = document.getElementById('pageTitleText');

const eraAboutSection = document.getElementById('eraAboutSection');
const eraAboutBody = document.getElementById('eraAboutBody');

const imageSection = document.getElementById('imageSection');
const imageGrid = document.getElementById('imageGrid');
const imageTotal = document.getElementById('imageTotal');
const imageMoreLink = document.getElementById('imageMoreLink');

const videoSection = document.getElementById('videoSection');
const videoGrid = document.getElementById('videoGrid');
const videoTotal = document.getElementById('videoTotal');
const videoMoreLink = document.getElementById('videoMoreLink');

const attachmentSection = document.getElementById('attachmentSection');
const attachmentList = document.getElementById('attachmentList');
const attachmentTotal = document.getElementById('attachmentTotal');
const attachmentMoreLink = document.getElementById('attachmentMoreLink');
const zipDownloadBtn = document.getElementById('zipDownloadBtn');

// Lightbox 需要能在"图片"栏目里翻遍这个纪元下的全部图片，而不是只有首屏展示的 8 张，
// 所以这里单独异步拉一份全量列表，缩略图仍然只渲染前 8 张。
let allImagesForLightbox = [];

async function loadEra() {
  if (!eraId) {
    skeletonTitleRow.hidden = true;
    contentEl.innerHTML = '<div class="empty-state">缺少纪元参数，<a href="/index.html">返回纪元时间轴</a></div>';
    return;
  }

  // 全量图片列表不阻塞首屏渲染，失败了就退回只能预览已展示的 8 张
  fetch(`/api/era/${encodeURIComponent(eraId)}/images`)
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data) allImagesForLightbox = data.items;
    })
    .catch(() => {});

  try {
    const res = await fetch(`/api/era/${encodeURIComponent(eraId)}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      skeletonTitleRow.hidden = true;
      contentEl.innerHTML = `<div class="empty-state">${escapeHtml(data.error || '纪元不存在')}</div>`;
      return;
    }
    const data = await res.json();
    render(data);
  } catch {
    skeletonTitleRow.hidden = true;
    contentEl.innerHTML = '<div class="empty-state">加载失败，请刷新重试</div>';
  }
}

function render(data) {
  renderBreadcrumb(data);
  renderTitle(data);
  renderAbout(data.about);

  contentEl.hidden = true;
  renderImages(data.images);
  renderAttachments(data.attachments);
  renderVideos(data.videos);

  const nothing = !data.about && !data.images.total && !data.videos.total && !data.attachments.total;
  if (nothing) {
    contentEl.hidden = false;
    contentEl.innerHTML = `
      <div class="empty-state">
        这个纪元下暂时没有内容<br>
        把图片/文档/视频放进 <code>${escapeHtml(data.name)}/Pictures</code>、
        <code>${escapeHtml(data.name)}/Documents</code>、<code>${escapeHtml(data.name)}/Videos</code>
        对应的文件夹后，刷新页面即可看到
      </div>
    `;
  }
}

function renderBreadcrumb(meta) {
  const label = meta ? `${escapeHtml(meta.icon)} ${escapeHtml(meta.label)}` : '当前纪元';
  breadcrumbEl.innerHTML = `<a href="/index.html">🏠 纪元时间轴</a> <span class="crumb-sep">›</span> <span class="crumb-current">${label}</span>`;
}

function renderTitle(meta) {
  skeletonTitleRow.hidden = true;
  if (!meta) return;
  pageTitleIcon.textContent = meta.icon;
  pageTitleText.textContent = meta.label;
  pageTitleRow.hidden = false;
}

async function renderAbout(about) {
  if (!about) { eraAboutSection.hidden = true; return; }
  eraAboutSection.hidden = false;
  await renderMarkdownInto(eraAboutBody, about);
}

function renderImages(images) {
  if (!images.total) { imageSection.hidden = true; return; }

  imageTotal.textContent = images.total;
  imageMoreLink.href = `/images.html?id=${encodeURIComponent(eraId)}`;

  imageGrid.innerHTML = '';
  images.items.forEach((img) => {
    const card = document.createElement('div');
    card.className = 'video-card gallery-card';
    card.innerHTML = `
      <div class="thumb"><img class="gallery-thumb-img" src="${escapeAttr(img.url)}" alt="${escapeAttr(img.name)}" loading="lazy"></div>
      <div class="name">${escapeHtml(img.name)}</div>
      <div class="meta">${formatSize(img.sizeBytes)}</div>
    `;
    card.addEventListener('click', () => openLightboxFor(img.id));
    imageGrid.appendChild(card);
  });
  imageSection.hidden = false;
}

function openLightboxFor(clickedId) {
  // 全量列表还没加载完就先退回只用当前已展示的 8 张，不阻塞用户点击
  const pool = allImagesForLightbox.length ? allImagesForLightbox : Array.from(
    imageGrid.querySelectorAll('.gallery-thumb-img')
  ).map((imgEl) => ({ url: imgEl.getAttribute('src'), name: imgEl.closest('.video-card').querySelector('.name').textContent }));

  const items = pool.map((i) => ({ url: i.url, caption: i.name }));
  const startIndex = Math.max(0, pool.findIndex((i) => i.id === clickedId));
  Lightbox.open(items, startIndex);
}

function renderVideos(videos) {
  if (!videos.total) { videoSection.hidden = true; return; }

  videoTotal.textContent = videos.total;
  videoMoreLink.href = `/videos.html?id=${encodeURIComponent(eraId)}`;

  videoGrid.innerHTML = '';
  videos.items.forEach((v) => {
    const card = document.createElement('div');
    card.className = 'video-card';
    card.innerHTML = `
      <div class="thumb">
        <img class="thumb-img" src="${escapeAttr(v.thumbnailUrl)}" alt="${escapeAttr(v.name)}" loading="lazy">
        <span class="thumb-fallback">▶</span>
        <span class="thumb-play-overlay">▶</span>
      </div>
      <div class="name">${escapeHtml(v.name)}</div>
      <div class="meta">${formatSize(v.sizeBytes)}</div>
    `;
    const img = card.querySelector('.thumb-img');
    const thumbEl = card.querySelector('.thumb');
    img.addEventListener('error', () => thumbEl.classList.add('thumb-fallback-active'));
    img.addEventListener('load', () => thumbEl.classList.add('thumb-loaded'));
    card.addEventListener('click', () => goToPlayer(v));
    videoGrid.appendChild(card);
  });
  videoSection.hidden = false;
}

function goToPlayer(v) {
  const params = new URLSearchParams({ id: v.id, name: v.name, era: eraId });
  if (v.captionId) params.set('caption', v.captionId);
  window.location.href = `/player.html?${params.toString()}`;
}

function renderAttachments(attachments) {
  if (!attachments.total) { attachmentSection.hidden = true; return; }

  attachmentTotal.textContent = attachments.total;
  attachmentMoreLink.href = `/attachments.html?id=${encodeURIComponent(eraId)}`;

  renderAttachmentListInto(attachmentList, attachments.items);
  attachmentSection.hidden = false;
}

zipDownloadBtn.addEventListener('click', () => {
  window.location.href = `/api/era/${encodeURIComponent(eraId)}/download-zip`;
});

loadEra();
