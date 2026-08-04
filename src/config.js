require('dotenv').config({ quiet: true });
const path = require('path');
const fs = require('fs');

function intEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : fallback;
}

function strEnv(name, fallback) {
  const raw = process.env[name];
  return raw === undefined || raw === '' ? fallback : raw;
}

const PORT = intEnv('PORT', 3000);
const NODE_ENV = strEnv('NODE_ENV', 'development');

// 源目录：程序会扫描这个目录下的一级子目录，每个一级子目录当作一个"纪元"（Era）。
// 兼容旧的 ROOT_DIR / VIDEO_DIR 命名，只设置了旧变量也能正常工作。
const SOURCE_DIR = process.env.SOURCE_DIR || process.env.ROOT_DIR || process.env.VIDEO_DIR;

// ---- 站点信息 ----
const SITE_NAME = strEnv('SITE_NAME', '拾光编年史');
const SITE_NAME_EN = strEnv('SITE_NAME_EN', 'EraLog');
// 版权年份：留空则由服务端在启动时取当前年份，避免每年手动改代码
const COPYRIGHT_YEAR = strEnv('COPYRIGHT_YEAR', '') || String(new Date().getFullYear());
// 主题：dark（默认冷色调）| warm（暖色调，家庭相册感更强）
const THEME = strEnv('THEME', 'dark') === 'warm' ? 'warm' : 'dark';

// ---- 简单访问密码（可选）----
// 留空 = 不启用；设置后全站会要求先在自定义登录页输入这个密码，登录成功后写一个
// HttpOnly Cookie 会话，作为"只在私网部署"之外的最低限度安全网，不是完整的账号系统。
const ACCESS_PASSWORD = strEnv('ACCESS_PASSWORD', '');
const LOGIN_TITLE = strEnv('LOGIN_TITLE', '请输入访问密码');
// 会话有效期（天）：0 = 关闭浏览器即失效（会话 Cookie，不设置 Max-Age）
const SESSION_EXPIRE_DAYS = Math.max(0, intEnv('SESSION_EXPIRE_DAYS', 30));

// ---- Markdown 编辑器的独立密码（可选功能）----
// 留空 = 整个编辑器功能不开放（/mdedit.html 和相关接口一律 404），因为这是一个能往
// SOURCE_DIR 里新建/修改/删除文件的功能，不像只读浏览那样"留空=可公开访问"是可接受的
// 默认值——写权限的功能默认关闭，需要显式设置密码才能用，更安全。
const MDEDIT_PASSWORD = strEnv('MDEDIT_PASSWORD', '');
const MDEDIT_LOGIN_TITLE = strEnv('MDEDIT_LOGIN_TITLE', '编辑器访问密码');

// ---- 搜索 ----
const SEARCH_LIMIT = Math.max(1, intEnv('SEARCH_LIMIT', 30));

// ---- 纪元内固定子目录/文件名约定（可自定义，比如改成中文目录名）----
const DIR_PICTURES = strEnv('DIR_PICTURES', 'Pictures');
const DIR_DOCUMENTS = strEnv('DIR_DOCUMENTS', 'Documents');
const DIR_VIDEOS = strEnv('DIR_VIDEOS', 'Videos');
const ABOUT_FILENAME = strEnv('ABOUT_FILENAME', 'about.md');
const PROFILE_FILENAME = strEnv('PROFILE_FILENAME', 'profile.md');

// ---- 首页/纪元详情页展示数量上限 ----
const HOME_IMAGE_LIMIT = intEnv('HOME_IMAGE_LIMIT', 8);
const HOME_VIDEO_LIMIT = intEnv('HOME_VIDEO_LIMIT', 4);
const HOME_DOC_LIMIT = intEnv('HOME_DOC_LIMIT', 10);

// ---- 缓存 ----
// 纪元内容扫描缓存：0 表示禁用缓存（每次请求都重新扫描磁盘，方便开发调试）
const ERA_CACHE_TTL_MS = Math.max(0, intEnv('ERA_CACHE_TTL_SECONDS', 15)) * 1000;
const VIDEO_CACHE_SECONDS = Math.max(0, intEnv('VIDEO_CACHE_DAYS', 7)) * 86400;
const THUMB_CACHE_SECONDS = Math.max(0, intEnv('THUMB_CACHE_DAYS', 1)) * 86400;
// 纪元内容缓存最多保留多少个纪元的条目（超过后淘汰最久未使用的），避免长期运行下无限增长
const ERA_CACHE_MAX_ENTRIES = intEnv('ERA_CACHE_MAX_ENTRIES', 200);

// ---- Markdown 在线阅读 ----
const MAX_MD_READ_BYTES = Math.max(1, intEnv('MAX_MD_READ_MB', 2)) * 1024 * 1024;

// ---- 视频缩略图（需要 ffmpeg）----
const THUMB_SEEK_SECONDS = Math.max(0, intEnv('THUMB_SEEK_SECONDS', 3));
const THUMB_WIDTH = Math.max(32, intEnv('THUMB_WIDTH', 320));

// ---- 排序方式：name（文件名）| mtime（修改时间，更适合按日期命名的相册）----
const SORT_BY = strEnv('SORT_BY', 'name') === 'mtime' ? 'mtime' : 'name';

// 视频缩略图缓存目录
const THUMBNAIL_DIR = path.join(__dirname, '..', 'data', 'thumbnails');
fs.mkdirSync(THUMBNAIL_DIR, { recursive: true });

function validateConfig() {
  const errors = [];

  if (!SOURCE_DIR) {
    errors.push('SOURCE_DIR 未设置，请在 .env 中指定源目录的绝对路径。');
  } else if (!fs.existsSync(SOURCE_DIR)) {
    errors.push(`SOURCE_DIR 指定的目录不存在: ${SOURCE_DIR}`);
  } else if (!fs.statSync(SOURCE_DIR).isDirectory()) {
    errors.push(`SOURCE_DIR 不是一个目录: ${SOURCE_DIR}`);
  }

  if (errors.length > 0) {
    console.error('\n配置错误，服务无法启动：\n');
    errors.forEach((e) => console.error('  - ' + e));
    console.error('\n请检查项目根目录下的 .env 文件（可参考 .env.example）。\n');
    process.exit(1);
  }
}

module.exports = {
  PORT,
  SOURCE_DIR: SOURCE_DIR ? path.resolve(SOURCE_DIR) : null,
  NODE_ENV,
  THUMBNAIL_DIR,
  SITE_NAME,
  SITE_NAME_EN,
  COPYRIGHT_YEAR,
  THEME,
  ACCESS_PASSWORD,
  LOGIN_TITLE,
  SESSION_EXPIRE_DAYS,
  MDEDIT_PASSWORD,
  MDEDIT_LOGIN_TITLE,
  SEARCH_LIMIT,
  DIR_PICTURES,
  DIR_DOCUMENTS,
  DIR_VIDEOS,
  ABOUT_FILENAME,
  PROFILE_FILENAME,
  HOME_IMAGE_LIMIT,
  HOME_VIDEO_LIMIT,
  HOME_DOC_LIMIT,
  ERA_CACHE_TTL_MS,
  ERA_CACHE_MAX_ENTRIES,
  VIDEO_CACHE_SECONDS,
  THUMB_CACHE_SECONDS,
  MAX_MD_READ_BYTES,
  THUMB_SEEK_SECONDS,
  THUMB_WIDTH,
  SORT_BY,
  isProduction: NODE_ENV === 'production',
  validateConfig,
};
