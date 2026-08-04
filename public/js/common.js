// 各页面共用的小工具函数：HTML 转义、文件大小格式化、URL 参数读取。

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : String(str);
  return div.innerHTML;
}

function escapeAttr(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatSize(bytes) {
  if (!bytes) return '未知大小';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return (mb / 1024).toFixed(2) + ' GB';
  return mb.toFixed(1) + ' MB';
}

function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

// 简单的"分批渲染 + 加载更多"：纪元图片/视频/文档有几百个时，一次性把 DOM 全部渲染出来
// 会让页面明显卡顿。这里每次只渲染 batchSize 个，剩下的先不生成 DOM，点"加载更多"再继续，
// 不需要后端配合分页接口——数据本身已经全量拿到手了，只是渲染节奏拆开。
function renderInBatches(container, items, batchSize, renderItem) {
  let rendered = 0;
  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.className = 'load-more-btn';

  function updateButtonLabel() {
    const remaining = items.length - rendered;
    moreBtn.textContent = `加载更多（还剩 ${remaining} 个）`;
  }

  function renderNextBatch() {
    const end = Math.min(rendered + batchSize, items.length);
    for (let i = rendered; i < end; i += 1) {
      renderItem(items[i], i);
    }
    rendered = end;
    if (rendered >= items.length) {
      moreBtn.remove();
    } else {
      updateButtonLabel();
    }
  }

  moreBtn.addEventListener('click', renderNextBatch);
  renderNextBatch();
  if (rendered < items.length) {
    container.after(moreBtn);
  }
}
