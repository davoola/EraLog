const eraId = getQueryParam('id');
const contentEl = document.getElementById('content');
const videoGrid = document.getElementById('videoGrid');
const titleText = document.getElementById('titleText');
const backLink = document.getElementById('backLink');

backLink.href = eraId ? `/browse.html?id=${encodeURIComponent(eraId)}` : '/index.html';

async function loadVideos() {
  if (!eraId) { contentEl.innerHTML = '<div class="empty-state">缺少纪元参数</div>'; return; }
  try {
    const res = await fetch(`/api/era/${encodeURIComponent(eraId)}/videos`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      contentEl.innerHTML = `<div class="empty-state">${escapeHtml(data.error || '加载失败')}</div>`;
      return;
    }
    const data = await res.json();
    const title = data.label ? `${data.label} · 全部视频` : '全部视频';
    titleText.textContent = title;
    document.title = title;
    render(data.items);
  } catch {
    contentEl.innerHTML = '<div class="empty-state">加载失败，请刷新重试</div>';
  }
}

function render(videos) {
  if (!videos.length) {
    contentEl.innerHTML = '<div class="empty-state">这个纪元下暂无视频</div>';
    return;
  }
  contentEl.innerHTML = '';
  videoGrid.innerHTML = '';

  renderInBatches(videoGrid, videos, 40, (v) => {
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
}

function goToPlayer(v) {
  const params = new URLSearchParams({ id: v.id, name: v.name, era: eraId });
  if (v.captionId) params.set('caption', v.captionId);
  window.location.href = `/player.html?${params.toString()}`;
}

loadVideos();
