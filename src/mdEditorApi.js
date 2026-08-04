const express = require('express');
const fs = require('fs');
const path = require('path');
const {
  resolveArbitraryDir,
  resolveMdFilePath,
  isSafeFileName,
} = require('./scanner');
const { SOURCE_DIR } = require('./config');

const router = express.Router();

function toRelPath(fullPath) {
  const rel = path.relative(SOURCE_DIR, fullPath).split(path.sep).join('/');
  return rel; // '' 表示 SOURCE_DIR 根目录本身
}

// ---- 目录树：列出某个目录下的直接子文件夹 + .md 文件（不递归，点进去再拉下一层）----
router.get('/api/mdedit/tree', async (req, res) => {
  const relPath = typeof req.query.path === 'string' ? req.query.path : '';
  const fullPath = resolveArbitraryDir(relPath);
  if (!fullPath) return res.status(400).json({ error: '路径不合法' });

  let entries;
  try {
    entries = await fs.promises.readdir(fullPath, { withFileTypes: true });
  } catch {
    return res.status(404).json({ error: '目录不存在' });
  }

  const folders = [];
  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const childFull = path.join(fullPath, entry.name);
    if (entry.isDirectory()) {
      folders.push({ name: entry.name, path: toRelPath(childFull) });
      continue;
    }
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      let stat;
      try {
        stat = await fs.promises.stat(childFull);
      } catch {
        continue;
      }
      files.push({
        name: entry.name,
        path: toRelPath(childFull),
        sizeBytes: stat.size,
        mtimeMs: stat.mtimeMs,
      });
    }
  }

  folders.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));

  // 面包屑：把 relPath 拆成逐级路径，方便前端渲染"根目录 › 01_kindergarten › Documents"
  const segments = relPath.split('/').filter(Boolean);
  const breadcrumb = [];
  let acc = '';
  segments.forEach((seg) => {
    acc = acc ? `${acc}/${seg}` : seg;
    breadcrumb.push({ name: seg, path: acc });
  });

  res.json({ path: relPath, breadcrumb, folders, files });
});

// ---- 读取单篇文档的原始内容（编辑器中间栏用）----
router.get('/api/mdedit/file', async (req, res) => {
  const relPath = typeof req.query.path === 'string' ? req.query.path : '';
  const fullPath = resolveMdFilePath(relPath);
  if (!fullPath) return res.status(400).json({ error: '路径不合法，只能是 .md 文件' });

  try {
    const [content, stat] = await Promise.all([
      fs.promises.readFile(fullPath, 'utf-8'),
      fs.promises.stat(fullPath),
    ]);
    res.json({
      path: relPath,
      name: path.basename(fullPath),
      content,
      sizeBytes: stat.size,
      mtimeMs: stat.mtimeMs,
    });
  } catch {
    res.status(404).json({ error: '文件不存在或无法读取' });
  }
});

// ---- 保存（新建或覆盖）一篇文档 ----
router.put('/api/mdedit/file', async (req, res) => {
  const { path: relPath, content } = req.body || {};
  const fullPath = resolveMdFilePath(relPath);
  if (!fullPath) return res.status(400).json({ error: '路径不合法，只能是 .md 文件' });
  if (typeof content !== 'string') return res.status(400).json({ error: '缺少文档内容' });

  // 只允许保存进"已经存在的文件夹"，不会因为一次保存就隐式创建一整串新目录——
  // 新建文件夹是单独一个接口（下面的 /api/mdedit/folder），行为更明确、不容易误操作。
  const parentDir = path.dirname(fullPath);
  try {
    const stat = await fs.promises.stat(parentDir);
    if (!stat.isDirectory()) throw new Error('not a directory');
  } catch {
    return res.status(400).json({ error: '目标文件夹不存在，请先创建文件夹' });
  }

  try {
    await fs.promises.writeFile(fullPath, content, 'utf-8');
    const stat = await fs.promises.stat(fullPath);
    res.json({ ok: true, path: relPath, sizeBytes: stat.size, mtimeMs: stat.mtimeMs });
  } catch (err) {
    console.error('保存文档失败:', err.message);
    res.status(500).json({ error: '保存失败' });
  }
});

// ---- 删除一篇文档 ----
router.delete('/api/mdedit/file', async (req, res) => {
  const relPath = typeof req.query.path === 'string' ? req.query.path : '';
  const fullPath = resolveMdFilePath(relPath);
  if (!fullPath) return res.status(400).json({ error: '路径不合法，只能是 .md 文件' });

  try {
    await fs.promises.unlink(fullPath);
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: '文件不存在或删除失败' });
  }
});

// ---- 重命名 / 移动一篇文档 ----
router.post('/api/mdedit/rename', async (req, res) => {
  const { oldPath, newPath } = req.body || {};
  const oldFull = resolveMdFilePath(oldPath);
  const newFull = resolveMdFilePath(newPath);
  if (!oldFull || !newFull) return res.status(400).json({ error: '路径不合法，只能是 .md 文件' });

  const newParent = path.dirname(newFull);
  try {
    const stat = await fs.promises.stat(newParent);
    if (!stat.isDirectory()) throw new Error('not a directory');
  } catch {
    return res.status(400).json({ error: '目标文件夹不存在' });
  }

  try {
    // 避免覆盖已存在的同名文件（除非就是原地重命名到自己——那种情况下 rename 本身是安全的）
    if (oldFull !== newFull) {
      const exists = await fs.promises.stat(newFull).then(() => true).catch(() => false);
      if (exists) return res.status(409).json({ error: '目标位置已经有同名文件了' });
    }
    await fs.promises.rename(oldFull, newFull);
    res.json({ ok: true, path: newPath });
  } catch (err) {
    console.error('重命名文档失败:', err.message);
    res.status(500).json({ error: '重命名失败' });
  }
});

// ---- 新建文件夹 ----
router.post('/api/mdedit/folder', async (req, res) => {
  const { path: parentRelPath, name } = req.body || {};
  const parentFull = resolveArbitraryDir(typeof parentRelPath === 'string' ? parentRelPath : '');
  if (!parentFull) return res.status(400).json({ error: '父目录路径不合法' });
  if (!isSafeFileName(name)) return res.status(400).json({ error: '文件夹名不合法' });

  const targetFull = path.join(parentFull, name.trim());
  try {
    await fs.promises.mkdir(targetFull, { recursive: false });
    res.json({ ok: true, path: toRelPath(targetFull) });
  } catch (err) {
    if (err.code === 'EEXIST') {
      return res.status(409).json({ error: '同名文件夹已经存在' });
    }
    console.error('创建文件夹失败:', err.message);
    res.status(500).json({ error: '创建文件夹失败' });
  }
});

module.exports = router;
