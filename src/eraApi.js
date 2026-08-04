const express = require('express');
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const {
  scanEras,
  scanEraContent,
  resolveEraDir,
  resolveReadableDocPath,
  resolveAttachmentPath,
  prettifyEraName,
  readProfile,
  searchAll,
} = require('./scanner');
const { HOME_IMAGE_LIMIT, HOME_VIDEO_LIMIT, HOME_DOC_LIMIT, MAX_MD_READ_BYTES, SEARCH_LIMIT } = require('./config');

const router = express.Router();

function toImagePayload(img) {
  return { id: img.id, name: img.name, sizeBytes: img.sizeBytes, url: `/image-view/${img.id}` };
}
function toAttachmentPayload(a) {
  return {
    id: a.id,
    name: a.name,
    sizeBytes: a.sizeBytes,
    readable: a.readable,
    downloadUrl: a.downloadUrl,
    readUrl: a.readUrl,
  };
}
function toVideoPayload(v) {
  return {
    id: v.id,
    name: v.name,
    sizeBytes: v.sizeBytes,
    thumbnailUrl: v.thumbnailUrl,
    captionId: v.captionId,
    captionReadUrl: v.captionReadUrl,
  };
}

// ---- 纪元时间轴 ----
router.get('/api/eras', async (req, res) => {
  try {
    const eras = await scanEras();
    res.json({ eras, siteReady: eras.length > 0 });
  } catch {
    res.status(500).json({ error: '扫描源目录失败' });
  }
});

// ---- 首页人物简介：avatar + profile.md ----
router.get('/api/profile', async (req, res) => {
  try {
    const { intro } = await readProfile();
    res.json({ intro, avatarUrl: '/profile-avatar' });
  } catch {
    res.status(500).json({ error: '读取简介失败' });
  }
});

// ---- 全站搜索：跨纪元模糊匹配文件名 ----
router.get('/api/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  if (!q.trim()) return res.json({ query: q, results: [], total: 0 });

  // 客户端可以传更小的 limit（比如只想要前 5 条做即时预览），但不能超过 .env 里配置的上限
  const requestedLimit = parseInt(req.query.limit, 10);
  const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
    ? Math.min(requestedLimit, SEARCH_LIMIT)
    : SEARCH_LIMIT;

  try {
    const { results, total } = await searchAll(q, limit);
    res.json({ query: q, results, total });
  } catch {
    res.status(500).json({ error: '搜索失败' });
  }
});

async function loadEraOr404(req, res) {
  const era = resolveEraDir(req.params.id);
  if (!era) {
    res.status(404).json({ error: '纪元不存在或无权访问' });
    return null;
  }
  let stat;
  try {
    stat = await fs.promises.stat(era.fullPath);
  } catch {
    res.status(404).json({ error: '纪元不存在' });
    return null;
  }
  if (!stat.isDirectory()) {
    res.status(404).json({ error: '纪元不存在' });
    return null;
  }
  return era;
}

// ---- 纪元详情：简介 + 首屏精简版媒体（图片/文档/视频各自的展示数量上限由 .env 配置）+
//      纪元的 label/icon 也一并返回，前端不需要再额外请求一次 /api/eras 来拿这两个字段 ----
router.get('/api/era/:id', async (req, res) => {
  const era = await loadEraOr404(req, res);
  if (!era) return;

  try {
    const [{ about, images, videos, attachments }, { label, icon }] = await Promise.all([
      scanEraContent(era.name, era.fullPath),
      prettifyEraName(era.name, era.fullPath),
    ]);
    res.json({
      id: req.params.id,
      name: era.name,
      label,
      icon,
      about,
      images: { items: images.slice(0, HOME_IMAGE_LIMIT).map(toImagePayload), total: images.length },
      attachments: {
        items: attachments.slice(0, HOME_DOC_LIMIT).map(toAttachmentPayload),
        total: attachments.length,
      },
      videos: { items: videos.slice(0, HOME_VIDEO_LIMIT).map(toVideoPayload), total: videos.length },
    });
  } catch {
    res.status(500).json({ error: '扫描纪元内容失败' });
  }
});

router.get('/api/era/:id/images', async (req, res) => {
  const era = await loadEraOr404(req, res);
  if (!era) return;
  try {
    const [{ images }, { label, icon }] = await Promise.all([
      scanEraContent(era.name, era.fullPath),
      prettifyEraName(era.name, era.fullPath),
    ]);
    res.json({ name: era.name, label, icon, items: images.map(toImagePayload), total: images.length });
  } catch {
    res.status(500).json({ error: '扫描纪元内容失败' });
  }
});

router.get('/api/era/:id/attachments', async (req, res) => {
  const era = await loadEraOr404(req, res);
  if (!era) return;
  try {
    const [{ attachments }, { label, icon }] = await Promise.all([
      scanEraContent(era.name, era.fullPath),
      prettifyEraName(era.name, era.fullPath),
    ]);
    res.json({ name: era.name, label, icon, items: attachments.map(toAttachmentPayload), total: attachments.length });
  } catch {
    res.status(500).json({ error: '扫描纪元内容失败' });
  }
});

router.get('/api/era/:id/videos', async (req, res) => {
  const era = await loadEraOr404(req, res);
  if (!era) return;
  try {
    const [{ videos }, { label, icon }] = await Promise.all([
      scanEraContent(era.name, era.fullPath),
      prettifyEraName(era.name, era.fullPath),
    ]);
    res.json({ name: era.name, label, icon, items: videos.map(toVideoPayload), total: videos.length });
  } catch {
    res.status(500).json({ error: '扫描纪元内容失败' });
  }
});

// 在线阅读：仅限 .md（文档栏目里的作文，或视频说明文字）
router.get('/api/doc-content/:id', async (req, res) => {
  const fullPath = resolveReadableDocPath(req.params.id);
  if (!fullPath) return res.status(404).json({ error: '文件不存在或无权访问' });

  let stat;
  try {
    stat = await fs.promises.stat(fullPath);
  } catch {
    return res.status(404).json({ error: '文件不存在或无权访问' });
  }
  if (stat.size > MAX_MD_READ_BYTES) {
    return res.status(413).json({ error: `文件过大（超过 ${Math.round(MAX_MD_READ_BYTES / 1024 / 1024)}MB），无法在线阅读，请下载查看` });
  }
  try {
    const content = await fs.promises.readFile(fullPath, 'utf-8');
    res.json({ name: path.basename(fullPath), content });
  } catch {
    res.status(500).json({ error: '读取文件失败' });
  }
});

// 一键打包下载：把这个纪元 Documents 文件夹下的全部文档打成 zip 流式返回
router.get('/api/era/:id/download-zip', async (req, res) => {
  const era = await loadEraOr404(req, res);
  if (!era) return;

  let attachments;
  try {
    attachments = (await scanEraContent(era.name, era.fullPath)).attachments;
  } catch {
    return res.status(500).json({ error: '扫描纪元内容失败' });
  }
  if (!attachments.length) {
    return res.status(404).json({ error: '这个纪元下没有可打包的文档' });
  }

  const zipName = `${era.name}-documents.zip`;
  const asciiFallback = zipName.replace(/[^\x20-\x7E]/g, '_');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(zipName)}`
  );

  const archive = archiver('zip', { zlib: { level: 6 } });
  archive.on('error', (err) => {
    console.error('打包下载出错:', err.message);
    if (!res.headersSent) res.status(500).end();
    else res.end();
  });
  archive.pipe(res);

  for (const a of attachments) {
    const fullPath = resolveAttachmentPath(a.id);
    if (fullPath) archive.file(fullPath, { name: a.name });
  }
  archive.finalize();
});

module.exports = router;
