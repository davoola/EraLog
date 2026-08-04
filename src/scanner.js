const fs = require('fs');
const path = require('path');
const {
  SOURCE_DIR,
  DIR_PICTURES,
  DIR_DOCUMENTS,
  DIR_VIDEOS,
  ABOUT_FILENAME,
  PROFILE_FILENAME,
  ERA_CACHE_TTL_MS,
  ERA_CACHE_MAX_ENTRIES,
  SORT_BY,
} = require('./config');

const VIDEO_EXT = new Set(['.mp4', '.mkv', '.webm', '.mov', '.m4v', '.avi']);
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp']);
// 文档：.md 可在线阅读+下载，其它类型只能下载（作文源文件/奖状原图之外的扫描件等）
const READABLE_DOC_EXT = new Set(['.md']);
const ATTACHMENT_EXT = new Set([
  '.md', '.doc', '.docx', '.pdf', '.txt', '.xls', '.xlsx', '.ppt', '.pptx',
  '.zip', '.rar', '.7z',
]);
// 视频手动封面图：和视频同名的图片文件，优先级高于 ffmpeg 自动截帧
const COVER_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

// ---- id 编解码：相对 SOURCE_DIR 的路径 <-> base64url，避免直接暴露真实磁盘路径 ----
function encodeId(relPath) {
  return Buffer.from(relPath, 'utf-8').toString('base64url');
}
function decodeId(id) {
  return Buffer.from(id, 'base64url').toString('utf-8');
}

function resolveSafePath(id, allowedExts) {
  let relPath;
  try {
    relPath = decodeId(id);
  } catch {
    return null;
  }
  const fullPath = path.resolve(SOURCE_DIR, relPath);
  const normalizedRoot = path.resolve(SOURCE_DIR) + path.sep;
  if (!fullPath.startsWith(normalizedRoot)) return null;
  const ext = path.extname(fullPath).toLowerCase();
  if (allowedExts && !allowedExts.has(ext)) return null;
  return fullPath;
}

function resolveImagePath(id) { return resolveSafePath(id, IMAGE_EXT); }
function resolveVideoPath(id) { return resolveSafePath(id, VIDEO_EXT); }
function resolveAttachmentPath(id) { return resolveSafePath(id, ATTACHMENT_EXT); }
function resolveReadableDocPath(id) { return resolveSafePath(id, READABLE_DOC_EXT); }

// 纪元 id：必须是 SOURCE_DIR 的直接一级子目录，不允许通过构造 id 跳到更深层级或跳出 SOURCE_DIR
function resolveEraDir(id) {
  let name;
  try {
    name = decodeId(id);
  } catch {
    return null;
  }
  if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) return null;
  const fullPath = path.resolve(SOURCE_DIR, name);
  const normalizedRoot = path.resolve(SOURCE_DIR) + path.sep;
  if (!fullPath.startsWith(normalizedRoot)) return null;
  return { name, fullPath };
}

// ---- Markdown 编辑器用的通用路径校验 ----
// 上面 resolveEraDir 之类的函数都假定固定的目录层级（纪元只能是一级子目录），
// 但编辑器需要"SOURCE_DIR 下面任意深度的任意文件夹"，所以单独写一套更通用的校验：
// 只保证解析出来的绝对路径确实落在 SOURCE_DIR 内部（或者就是 SOURCE_DIR 本身），
// 不对层级深度做任何假设。相对路径一律用正斜杠 /，不管请求方传来的是什么格式。
function resolveArbitraryDir(relPath) {
  if (typeof relPath !== 'string') return null;
  if (relPath.includes('\0')) return null;
  const normalized = relPath.replace(/^\/+/, '').replace(/\\/g, '/');
  const fullPath = path.resolve(SOURCE_DIR, normalized);
  const rootResolved = path.resolve(SOURCE_DIR);
  const rootWithSep = rootResolved + path.sep;
  if (fullPath !== rootResolved && !fullPath.startsWith(rootWithSep)) return null;
  return fullPath;
}

// 同上，但额外要求路径以 .md 结尾——编辑器的读/写/删/改名接口只允许触碰 Markdown 文件，
// 不能通过这套接口动到 SOURCE_DIR 里的图片、视频或其它任何文件类型。
function resolveMdFilePath(relPath) {
  if (typeof relPath !== 'string' || !relPath.toLowerCase().endsWith('.md')) return null;
  return resolveArbitraryDir(relPath);
}

// 校验一个"文件名/文件夹名"本身（不是完整路径）是否安全：不能是空、不能含路径分隔符、
// 不能是 . 或 ..、不能以 . 开头（避免生成隐藏文件/文件夹，本站其它扫描逻辑都会跳过它们，
// 容易让人以为"明明保存了怎么列表里没有"）。
function isSafeFileName(name) {
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (trimmed === '.' || trimmed === '..') return false;
  if (trimmed.startsWith('.')) return false;
  if (/[/\\]/.test(trimmed)) return false;
  return true;
}


// 在一个目录下按（不区分大小写的）名字找子项，找不到返回 null
async function findChildCaseInsensitive(dirFullPath, targetName) {
  let entries;
  try {
    entries = await fs.promises.readdir(dirFullPath, { withFileTypes: true });
  } catch {
    return null;
  }
  const lower = targetName.toLowerCase();
  return entries.find((e) => e.name.toLowerCase() === lower) || null;
}

// ---- 纪元名称美化：把 "01_kindergarten" 这样的目录名转成好看的中文纪元名 ----
const ERA_LABELS = [
  { keys: ['kindergarten', '幼儿园', '幼儿'], label: '幼儿园纪元', icon: '🧸' },
  { keys: ['elementary', 'primary', '小学'], label: '小学纪元', icon: '🎒' },
  { keys: ['middle', 'junior', '初中'], label: '初中纪元', icon: '📘' },
  { keys: ['high', 'senior', '高中'], label: '高中纪元', icon: '📖' },
  { keys: ['university', 'college', '大学'], label: '大学纪元', icon: '🎓' },
];

function stripOrderPrefix(name) {
  return name.replace(/^\s*\d+[_\-.\s]+/, '');
}

function parseOrder(name) {
  const m = name.match(/^\s*(\d+)/);
  return m ? parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER;
}

function heuristicEraLabel(name) {
  const stripped = stripOrderPrefix(name).trim() || name;
  const lower = stripped.toLowerCase();
  for (const entry of ERA_LABELS) {
    if (entry.keys.some((k) => lower.includes(k))) {
      return { label: entry.label, icon: entry.icon };
    }
  }
  return { label: stripped.replace(/[_-]+/g, ' '), icon: '📁' };
}

// ---- 纪元名称/图标外部配置 ----
// 优先级：纪元目录内的 era.json（单独覆盖这一个纪元）> SOURCE_DIR 根目录的 eras.json
// （集中配置所有纪元，key 为目录名）> 内置的英文关键词识别 > 直接使用去掉数字前缀的原目录名。
// 两份 json 都是可选的，不存在就跳过，不影响正常运行。
let rootLabelsCache = null; // { mtimeMs, data } | null（还没读过）
async function readRootLabelsConfig() {
  const filePath = path.join(SOURCE_DIR, 'eras.json');
  let stat;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    rootLabelsCache = null;
    return null;
  }
  if (rootLabelsCache && rootLabelsCache.mtimeMs === stat.mtimeMs) {
    return rootLabelsCache.data;
  }
  try {
    const raw = await fs.promises.readFile(filePath, 'utf-8');
    const data = JSON.parse(raw);
    rootLabelsCache = { mtimeMs: stat.mtimeMs, data };
    return data;
  } catch (err) {
    console.error('解析 eras.json 失败，将忽略这份配置:', err.message);
    rootLabelsCache = null;
    return null;
  }
}

// era.json 同样用 mtime 做缓存，避免每次访问纪元详情页都重新扫描目录 + 读文件 + 解析 JSON。
// 用 eraFullPath 当 key；大小写不敏感场景下才需要真的做一次目录扫描（findChildCaseInsensitive），
// 正常"文件名就叫 era.json"这种最常见情况，直接 stat 精确路径就能命中，不用扫整个目录。
const eraJsonCache = new Map(); // eraFullPath -> { mtimeMs, data }
async function readEraJsonOverride(eraFullPath) {
  const exactPath = path.join(eraFullPath, 'era.json');
  let stat;
  try {
    stat = await fs.promises.stat(exactPath);
  } catch {
    // 精确文件名没找到，可能是大小写不同（比如 Era.json），退一步做一次大小写不敏感扫描
    const entry = await findChildCaseInsensitive(eraFullPath, 'era.json');
    if (!entry || !entry.isFile()) {
      eraJsonCache.delete(eraFullPath);
      return null;
    }
    const fallbackPath = path.join(eraFullPath, entry.name);
    try {
      stat = await fs.promises.stat(fallbackPath);
    } catch {
      return null;
    }
    return readAndCacheEraJson(eraFullPath, fallbackPath, stat);
  }
  return readAndCacheEraJson(eraFullPath, exactPath, stat);
}

async function readAndCacheEraJson(eraFullPath, filePath, stat) {
  const cached = eraJsonCache.get(eraFullPath);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.data;
  }
  try {
    const raw = await fs.promises.readFile(filePath, 'utf-8');
    const data = JSON.parse(raw);
    eraJsonCache.set(eraFullPath, { mtimeMs: stat.mtimeMs, data });
    return data;
  } catch (err) {
    console.error(`解析 ${filePath} 失败，将忽略这份配置:`, err.message);
    eraJsonCache.delete(eraFullPath);
    return null;
  }
}

async function prettifyEraName(name, eraFullPath) {
  const fallback = heuristicEraLabel(name);

  const [rootLabels, eraOverride] = await Promise.all([
    readRootLabelsConfig(),
    eraFullPath ? readEraJsonOverride(eraFullPath) : Promise.resolve(null),
  ]);

  const rootEntry = rootLabels && typeof rootLabels === 'object' ? rootLabels[name] : null;

  return {
    label: (eraOverride && eraOverride.label) || (rootEntry && rootEntry.label) || fallback.label,
    icon: (eraOverride && eraOverride.icon) || (rootEntry && rootEntry.icon) || fallback.icon,
  };
}

// ---- 排序：按文件名（默认）或按修改时间（SORT_BY=mtime，更适合按拍摄日期归档的相册）----
function sortItems(items) {
  if (SORT_BY === 'mtime') {
    items.sort((a, b) => (a.mtimeMs || 0) - (b.mtimeMs || 0));
  } else {
    items.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  }
  return items;
}

// ---- 递归收集某个子文件夹（Pictures/Documents/Videos）下面的文件，按类型分类 ----
async function collectImages(dirFullPath, relBase) {
  const results = [];
  async function walk(fullPath, relPath) {
    let entries;
    try {
      entries = await fs.promises.readdir(fullPath, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const childFull = path.join(fullPath, entry.name);
      const childRel = relPath ? `${relPath}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(childFull, childRel);
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!IMAGE_EXT.has(ext)) continue;
      let stat;
      try {
        stat = await fs.promises.stat(childFull);
      } catch {
        continue;
      }
      results.push({
        id: encodeId(`${relBase}/${childRel}`),
        name: entry.name,
        sizeBytes: stat.size,
        mtimeMs: stat.mtimeMs,
      });
    }
  }
  await walk(dirFullPath, '');
  return sortItems(results);
}

async function collectAttachments(dirFullPath, relBase) {
  const results = [];
  async function walk(fullPath, relPath) {
    let entries;
    try {
      entries = await fs.promises.readdir(fullPath, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const childFull = path.join(fullPath, entry.name);
      const childRel = relPath ? `${relPath}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(childFull, childRel);
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!ATTACHMENT_EXT.has(ext)) continue;
      let stat;
      try {
        stat = await fs.promises.stat(childFull);
      } catch {
        continue;
      }
      const id = encodeId(`${relBase}/${childRel}`);
      results.push({
        id,
        name: entry.name,
        sizeBytes: stat.size,
        mtimeMs: stat.mtimeMs,
        readable: READABLE_DOC_EXT.has(ext),
        downloadUrl: `/attachment-download/${id}`,
        readUrl: READABLE_DOC_EXT.has(ext) ? `/api/doc-content/${id}` : null,
      });
    }
  }
  await walk(dirFullPath, '');
  return sortItems(results);
}

async function collectVideos(dirFullPath, relBase) {
  const results = [];
  async function walk(fullPath, relPath) {
    let entries;
    try {
      entries = await fs.promises.readdir(fullPath, { withFileTypes: true });
    } catch {
      return;
    }
    // 同目录下同名 .md 会被当作视频的"说明文字"；同名 jpg/png/webp 会被当作手动封面
    const baseNameToMd = new Map();
    const baseNameToCover = new Map();
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      const base = path.basename(entry.name, path.extname(entry.name));
      if (ext === '.md') baseNameToMd.set(base, entry.name);
      if (COVER_EXT.includes(ext) && !baseNameToCover.has(base)) {
        baseNameToCover.set(base, entry.name);
      }
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const childFull = path.join(fullPath, entry.name);
      const childRel = relPath ? `${relPath}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(childFull, childRel);
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!VIDEO_EXT.has(ext)) continue;
      let stat;
      try {
        stat = await fs.promises.stat(childFull);
      } catch {
        continue;
      }
      const id = encodeId(`${relBase}/${childRel}`);
      const base = path.basename(entry.name, ext);
      const mdName = baseNameToMd.get(base);
      const captionId = mdName ? encodeId(`${relBase}/${relPath ? `${relPath}/${mdName}` : mdName}`) : null;
      const coverName = baseNameToCover.get(base);
      const coverId = coverName ? encodeId(`${relBase}/${relPath ? `${relPath}/${coverName}` : coverName}`) : null;
      results.push({
        id,
        name: entry.name,
        sizeBytes: stat.size,
        mtimeMs: stat.mtimeMs,
        thumbnailUrl: coverId ? `/video-thumbnail/${id}?cover=${coverId}` : `/video-thumbnail/${id}`,
        coverId,
        captionId,
        captionReadUrl: captionId ? `/api/doc-content/${captionId}` : null,
      });
    }
  }
  await walk(dirFullPath, '');
  return sortItems(results);
}

// ---- 纪元内容缓存（简介 + 图片/文档/视频全量列表）----
// 简单 LRU：Map 天然按插入顺序遍历，每次命中就"删除再重新插入"顶到最新，
// 超过上限就把最旧的（Map 里排最前面的）删掉，避免长期运行下无限增长。
const eraContentCache = new Map();
const eraContentInFlight = new Map();

function touchCache(key, value) {
  if (eraContentCache.has(key)) eraContentCache.delete(key);
  eraContentCache.set(key, { value, cachedAt: Date.now() });
  while (eraContentCache.size > ERA_CACHE_MAX_ENTRIES) {
    const oldestKey = eraContentCache.keys().next().value;
    eraContentCache.delete(oldestKey);
  }
}

async function scanEraContentUncached(eraName, eraFullPath) {
  const [picturesEntry, documentsEntry, videosEntry, aboutEntry] = await Promise.all([
    findChildCaseInsensitive(eraFullPath, DIR_PICTURES),
    findChildCaseInsensitive(eraFullPath, DIR_DOCUMENTS),
    findChildCaseInsensitive(eraFullPath, DIR_VIDEOS),
    findChildCaseInsensitive(eraFullPath, ABOUT_FILENAME),
  ]);

  const images = picturesEntry && picturesEntry.isDirectory()
    ? await collectImages(path.join(eraFullPath, picturesEntry.name), `${eraName}/${picturesEntry.name}`)
    : [];
  const attachments = documentsEntry && documentsEntry.isDirectory()
    ? await collectAttachments(path.join(eraFullPath, documentsEntry.name), `${eraName}/${documentsEntry.name}`)
    : [];
  const videos = videosEntry && videosEntry.isDirectory()
    ? await collectVideos(path.join(eraFullPath, videosEntry.name), `${eraName}/${videosEntry.name}`)
    : [];

  let about = null;
  if (aboutEntry && aboutEntry.isFile()) {
    try {
      about = await fs.promises.readFile(path.join(eraFullPath, aboutEntry.name), 'utf-8');
    } catch {
      about = null;
    }
  }

  return { about, images, attachments, videos };
}

function scanEraContent(eraName, eraFullPath) {
  // 缓存 key 同时带上完整路径，不只用目录名——单纯用 eraName 的话，理论上如果 SOURCE_DIR
  // 在服务运行期间被改指向了另一棵目录树、又刚好有同名的一级子目录，会命中别的目录的旧缓存。
  const key = `${eraName}::${eraFullPath}`;
  const now = Date.now();
  const cached = eraContentCache.get(key);
  if (cached && (ERA_CACHE_TTL_MS === 0 ? false : now - cached.cachedAt < ERA_CACHE_TTL_MS)) {
    return Promise.resolve(cached.value);
  }
  if (eraContentInFlight.has(key)) return eraContentInFlight.get(key);

  const promise = scanEraContentUncached(eraName, eraFullPath)
    .then((value) => {
      touchCache(key, value);
      eraContentInFlight.delete(key);
      return value;
    })
    .catch((err) => {
      eraContentInFlight.delete(key);
      throw err;
    });
  eraContentInFlight.set(key, promise);
  return promise;
}

async function scanEras() {
  let entries;
  try {
    entries = await fs.promises.readdir(SOURCE_DIR, { withFileTypes: true });
  } catch (err) {
    console.error(`扫描源目录失败 ${SOURCE_DIR}:`, err.message);
    return [];
  }

  const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('.'));

  // 并发扫描所有纪元，而不是一个个排队等：每个纪元的 label/icon 识别和内容扫描本身
  // 已经并发了（Promise.all），但纪元之间原来是串行的 for...of + await，纪元数量一多
  // （尤其是首次冷启动、缓存还没预热时）首页首屏会被拖得很慢。单个纪元扫描失败不影响
  // 其它纪元，靠 .catch() 兜底成空内容，而不是让 Promise.all 整体 reject。
  const eras = await Promise.all(dirs.map(async (entry) => {
    const eraFullPath = path.join(SOURCE_DIR, entry.name);
    const [{ label, icon }, content] = await Promise.all([
      prettifyEraName(entry.name, eraFullPath),
      scanEraContent(entry.name, eraFullPath).catch(() => ({ images: [], attachments: [], videos: [] })),
    ]);
    return {
      id: encodeId(entry.name),
      name: entry.name,
      label,
      icon,
      order: parseOrder(entry.name),
      imageCount: content.images.length,
      attachmentCount: content.attachments.length,
      videoCount: content.videos.length,
    };
  }));

  eras.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'zh-CN'));
  return eras;
}

// 递归收集 SOURCE_DIR 下全部视频（跨所有纪元的 Videos 文件夹），给缩略图孤儿清理任务用
async function walkAllVideos() {
  const eras = await scanEras();
  const results = [];
  for (const era of eras) {
    try {
      const content = await scanEraContent(era.name, path.join(SOURCE_DIR, era.name));
      results.push(...content.videos);
    } catch {
      // 忽略单个纪元的扫描失败
    }
  }
  return results;
}

// ---- 首页人物简介：SOURCE_DIR/profile.md + SOURCE_DIR 下的 avatar.(png|jpg|jpeg|webp) ----
// 都是可选的：profile.md 不存在就不显示简介文字，头像找不到就交给前端 fallback 到内置占位图。
async function readProfile() {
  const [mdEntry, ...avatarChecks] = await Promise.all([
    findChildCaseInsensitive(SOURCE_DIR, PROFILE_FILENAME),
    ...COVER_EXT.map((ext) => findChildCaseInsensitive(SOURCE_DIR, `avatar${ext}`)),
  ]);

  let intro = null;
  if (mdEntry && mdEntry.isFile()) {
    try {
      intro = await fs.promises.readFile(path.join(SOURCE_DIR, mdEntry.name), 'utf-8');
    } catch {
      intro = null;
    }
  }

  const avatarEntry = avatarChecks.find(Boolean);
  const avatarPath = avatarEntry ? path.join(SOURCE_DIR, avatarEntry.name) : null;

  return { intro, avatarPath };
}

function toSearchImagePayload(img) {
  return { url: `/image-view/${img.id}` };
}
function toSearchAttachmentPayload(a) {
  return { downloadUrl: a.downloadUrl, readUrl: a.readUrl, readable: a.readable };
}
function toSearchVideoPayload(v) {
  return { thumbnailUrl: v.thumbnailUrl, captionId: v.captionId, captionReadUrl: v.captionReadUrl };
}

// 全站搜索：跨全部纪元模糊匹配图片/文档/视频文件名，复用已有的短 TTL 缓存，不做额外磁盘扫描。
// 结果条数在服务端截断到 limit（默认取 .env 里的 SEARCH_LIMIT），避免纪元/文件很多时
// 把几千条 JSON 都发给前端、又被前端截断——服务端一旦凑够 limit 条就不再往结果数组里塞了，
// 但仍然会数完全部匹配的总数（total），方便前端提示"还有 N 个结果"。
async function searchAll(query, limit) {
  const q = query.trim().toLowerCase();
  if (!q) return { results: [], total: 0 };

  const eras = await scanEras();
  const results = [];
  let total = 0;

  const matchType = (list, type, era, toPayload) => {
    for (const item of list) {
      if (!item.name.toLowerCase().includes(q)) continue;
      total += 1;
      if (results.length >= limit) continue; // 数量继续数，但不再往返回结果里塞
      results.push({
        type,
        id: item.id,
        name: item.name,
        eraId: era.id,
        eraLabel: era.label,
        eraIcon: era.icon,
        ...toPayload(item),
      });
    }
  };

  for (const era of eras) {
    let content;
    try {
      content = await scanEraContent(era.name, path.join(SOURCE_DIR, era.name));
    } catch {
      continue;
    }
    matchType(content.images, 'image', era, toSearchImagePayload);
    matchType(content.attachments, 'document', era, toSearchAttachmentPayload);
    matchType(content.videos, 'video', era, toSearchVideoPayload);
  }

  return { results, total };
}

module.exports = {
  encodeId,
  decodeId,
  resolveEraDir,
  resolveArbitraryDir,
  resolveMdFilePath,
  isSafeFileName,
  resolveImagePath,
  resolveVideoPath,
  resolveAttachmentPath,
  resolveReadableDocPath,
  scanEras,
  scanEraContent,
  walkAllVideos,
  readProfile,
  searchAll,
  prettifyEraName,
  IMAGE_EXT,
  VIDEO_EXT,
  ATTACHMENT_EXT,
  READABLE_DOC_EXT,
  COVER_EXT,
};
