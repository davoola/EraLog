const eraId = getQueryParam('id');
const contentEl = document.getElementById('content');
const attachmentListEl = document.getElementById('attachmentList');
const titleText = document.getElementById('titleText');
const backLink = document.getElementById('backLink');
const zipDownloadBtn = document.getElementById('zipDownloadBtn');

backLink.href = eraId ? `/browse.html?id=${encodeURIComponent(eraId)}` : '/index.html';
zipDownloadBtn.addEventListener('click', () => {
  if (eraId) window.location.href = `/api/era/${encodeURIComponent(eraId)}/download-zip`;
});

async function loadAttachments() {
  if (!eraId) { contentEl.innerHTML = '<div class="empty-state">缺少纪元参数</div>'; return; }
  try {
    const res = await fetch(`/api/era/${encodeURIComponent(eraId)}/attachments`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      contentEl.innerHTML = `<div class="empty-state">${escapeHtml(data.error || '加载失败')}</div>`;
      return;
    }
    const data = await res.json();
    const title = data.label ? `${data.label} · 全部文档` : '全部文档';
    titleText.textContent = title;
    document.title = title;
    if (!data.items.length) {
      contentEl.innerHTML = '<div class="empty-state">这个纪元下暂无文档</div>';
      return;
    }
    contentEl.innerHTML = '';
    renderAttachmentListBatched(attachmentListEl, data.items, 50);
  } catch {
    contentEl.innerHTML = '<div class="empty-state">加载失败，请刷新重试</div>';
  }
}

loadAttachments();
