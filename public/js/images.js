const eraId = getQueryParam('id');
const contentEl = document.getElementById('content');
const imageGrid = document.getElementById('imageGrid');
const titleText = document.getElementById('titleText');
const backLink = document.getElementById('backLink');

backLink.href = eraId ? `/browse.html?id=${encodeURIComponent(eraId)}` : '/index.html';

let allImages = [];

async function loadImages() {
  if (!eraId) { contentEl.innerHTML = '<div class="empty-state">缺少纪元参数</div>'; return; }
  try {
    const res = await fetch(`/api/era/${encodeURIComponent(eraId)}/images`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      contentEl.innerHTML = `<div class="empty-state">${escapeHtml(data.error || '加载失败')}</div>`;
      return;
    }
    const data = await res.json();
    const title = data.label ? `${data.label} · 全部图片` : '全部图片';
    titleText.textContent = title;
    document.title = title;
    allImages = data.items;
    render(data.items);
  } catch {
    contentEl.innerHTML = '<div class="empty-state">加载失败，请刷新重试</div>';
  }
}

function render(images) {
  if (!images.length) {
    contentEl.innerHTML = '<div class="empty-state">这个纪元下暂无图片</div>';
    return;
  }
  contentEl.innerHTML = '';
  imageGrid.innerHTML = '';

  // 相册场景下文件名/大小的持续展示价值不大：改成只在悬浮时通过原生 title 提示看文件名，
  // 卡片本身只留缩略图，同屏能塞下更多张（配合 .photo-grid 更小的 minmax）。
  renderInBatches(imageGrid, images, 60, (img, index) => {
    const card = document.createElement('div');
    card.className = 'video-card gallery-card photo-card';
    card.title = img.name;
    card.innerHTML = `
      <div class="thumb photo-thumb"><img class="gallery-thumb-img" src="${escapeAttr(img.url)}" alt="${escapeAttr(img.name)}" loading="lazy"></div>
    `;
    card.addEventListener('click', () => {
      const items = allImages.map((i) => ({ url: i.url, caption: i.name }));
      Lightbox.open(items, index);
    });
    imageGrid.appendChild(card);
  });
}

loadImages();
