const id = getQueryParam('id');
const name = getQueryParam('name') || '';
const eraId = getQueryParam('era') || '';
const captionId = getQueryParam('caption') || '';

const videoNameText = document.getElementById('videoNameText');
const backLink = document.getElementById('backLink');
const player = document.getElementById('player');
const captionBlock = document.getElementById('captionBlock');
const captionToggle = document.getElementById('captionToggle');
const captionPanel = document.getElementById('captionPanel');
const captionBody = document.getElementById('captionBody');

videoNameText.textContent = name || '正在播放';
document.title = name || '正在播放';

backLink.href = eraId ? `/browse.html?id=${encodeURIComponent(eraId)}` : '/index.html';

if (id) {
  player.src = `/video-stream/${id}`;
} else {
  videoNameText.textContent = '视频不存在';
}

// 说明文字默认折叠：不遮挡视频操作区，点击标题栏展开/收起
captionToggle.addEventListener('click', () => {
  const expanded = captionToggle.getAttribute('aria-expanded') === 'true';
  captionToggle.setAttribute('aria-expanded', String(!expanded));
  captionPanel.hidden = expanded;
});

if (captionId) {
  fetch(`/api/doc-content/${captionId}`)
    .then((res) => res.json())
    .then(async (data) => {
      if (data && data.content) {
        await renderMarkdownInto(captionBody, data.content);
        captionBlock.hidden = false;
      }
    })
    .catch(() => {});
}
