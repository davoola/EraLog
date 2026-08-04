const path = require('path');
const fs = require('fs');
const express = require('express');

const config = require('./config');
config.validateConfig();

const auth = require('./auth');
const editorAuth = require('./editorAuth');
const eraApiRouter = require('./eraApi');
const mdEditorApiRouter = require('./mdEditorApi');
const { streamVideo } = require('./videoStream');
const { getOrCreateThumbnail, checkFfmpegAvailable, cleanupOrphanedThumbnails } = require('./thumbnail');
const { downloadAttachment } = require('./attachmentDownload');
const { viewImage } = require('./imageView');
const { readProfile } = require('./scanner');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// 极简 HTML 转义：只用于把 .env 里的配置值（比如 LOGIN_TITLE）安全地拼进服务端渲染的 HTML 里，
// 避免部署者在 .env 里不小心/故意写了 < > 之类字符时破坏页面结构或引入注入。
function escapeHtmlForTemplate(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const app = express();
app.disable('x-powered-by');

app.use(express.json());

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' https: data:",
      "connect-src 'self'",
      "media-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ')
  );
  next();
});

// ---- Markdown 编辑器功能开关 ----
// 没设置 MDEDIT_PASSWORD 就整体当作没这个功能，相关页面/接口一律 404，而不是"能访问但没有
// 密码保护"——这是一个能写文件的功能，默认关闭比默认开放更安全。放在所有路由最前面，
// 不管站点本身有没有开密码保护都优先生效。
const EDITOR_PATH_PREFIXES = ['/mdedit.html', '/mdedit-login.html', '/api/mdedit/', '/api/mdedit-auth/'];
app.use((req, res, next) => {
  const isEditorPath = EDITOR_PATH_PREFIXES.some((p) => req.path === p || req.path.startsWith(p));
  if (isEditorPath && !config.MDEDIT_PASSWORD) {
    return res.status(404).json({ error: '编辑器功能未启用（需要在 .env 设置 MDEDIT_PASSWORD 后重启服务）' });
  }
  next();
});

// ---- 可选的最低限度访问保护（自定义登录页 + Cookie 会话，取代 HTTP Basic Auth）----
// ACCESS_PASSWORD 留空则完全不启用；设置了就要求先在 /login.html 输入密码。
// 放在这里（路由之前）保证除了登录页自身需要的公开资源外，其它所有路由都受保护，
// 编辑器相关页面也不例外——如果站点本身开了密码保护，编辑器是"要先过站点密码这一关，
// 再过编辑器自己的密码"这样叠加的两层门槛。
app.use(auth.requireAuth);

// ---- Markdown 编辑器自己的独立密码保护，只作用在编辑器相关路径上 ----
// 不是全局中间件：只有请求路径确实是 /mdedit.html 或 /api/mdedit/ 开头时，才会要求
// 编辑器自己的会话 Cookie；其它页面/接口完全不受这层影响。/mdedit-login.html 和
// /api/mdedit-auth/* 本身在 editorAuth 的公开路径名单里，不会被拦下来（否则会先有
// "要登录才能打开登录页"这种鸡生蛋的问题）。
app.use((req, res, next) => {
  const needsEditorAuth = req.path === '/mdedit.html' || req.path.startsWith('/api/mdedit/');
  if (!needsEditorAuth) return next();
  editorAuth.requireAuth(req, res, next);
});

app.post('/api/mdedit-auth/login', (req, res) => {
  if (!editorAuth.isEnabled()) {
    return res.status(400).json({ error: '未启用编辑器密码保护' });
  }

  const ip = auth.getClientIp(req);
  if (editorAuth.isLockedOut(ip)) {
    return res.status(429).json({ error: '尝试次数过多，请稍后再试' });
  }

  const { password } = req.body || {};
  if (!editorAuth.verifyPassword(password)) {
    editorAuth.recordLoginFailure(ip);
    return res.status(401).json({ error: '密码不正确' });
  }

  editorAuth.clearLoginAttempts(ip);
  const token = editorAuth.createSession();
  editorAuth.setSessionCookie(res, token);
  res.json({ ok: true });
});

app.post('/api/mdedit-auth/logout', (req, res) => {
  const cookies = auth.parseCookies(req);
  editorAuth.destroySession(cookies[editorAuth.cookieName]);
  editorAuth.clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/login', (req, res) => {
  if (!auth.isEnabled()) {
    return res.status(400).json({ error: '未启用密码保护' });
  }

  const ip = auth.getClientIp(req);
  if (auth.isLockedOut(ip)) {
    return res.status(429).json({ error: '尝试次数过多，请稍后再试' });
  }

  const { password } = req.body || {};
  if (!auth.verifyPassword(password)) {
    auth.recordLoginFailure(ip);
    return res.status(401).json({ error: '密码不正确' });
  }

  auth.clearLoginAttempts(ip);
  const token = auth.createSession();
  auth.setSessionCookie(res, token);
  res.json({ ok: true });
});

app.post('/api/auth/logout', (req, res) => {
  const cookies = auth.parseCookies(req);
  auth.destroySession(cookies[auth.COOKIE_NAME]);
  auth.clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/site-config', (req, res) => {
  res.json({
    siteName: config.SITE_NAME,
    siteNameEn: config.SITE_NAME_EN,
    copyrightYear: config.COPYRIGHT_YEAR,
    theme: config.THEME,
    loginTitle: config.LOGIN_TITLE,
    authEnabled: auth.isEnabled(),
    mdeditEnabled: Boolean(config.MDEDIT_PASSWORD),
    mdeditLoginTitle: config.MDEDIT_LOGIN_TITLE,
    mdeditAuthEnabled: editorAuth.isEnabled(),
  });
});

app.use(eraApiRouter);
app.use(mdEditorApiRouter);

app.get('/video-stream/:id', streamVideo);
app.get('/attachment-download/:id', downloadAttachment);
app.get('/image-view/:id', viewImage);

app.get('/video-thumbnail/:id', async (req, res) => {
  try {
    const thumbPath = await getOrCreateThumbnail(req.params.id, req.query.cover);
    if (!thumbPath) return res.status(404).json({ error: '缩略图不可用' });
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', `private, max-age=${config.THUMB_CACHE_SECONDS}`);
    res.sendFile(thumbPath);
  } catch (err) {
    console.error('获取缩略图出错:', err);
    res.status(404).json({ error: '缩略图不可用' });
  }
});

// 首页人物头像：优先用 SOURCE_DIR/avatar.(png|jpg|jpeg|webp)，找不到就回退到内置占位图，
// 这样前端只需要固定引用这一个 URL，不用关心真实文件在哪、后缀是什么。
app.get('/profile-avatar', async (req, res) => {
  try {
    const { avatarPath } = await readProfile();
    const finalPath = avatarPath || path.join(PUBLIC_DIR, 'images', 'avatar.png');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.sendFile(finalPath);
  } catch (err) {
    console.error('获取头像出错:', err);
    res.status(404).end();
  }
});

app.get('/', (req, res) => {
  res.redirect('/index.html');
});

// ---- HTML 页面：服务端直接把当前主题写进 <html data-theme="..."> 属性再返回，
// 而不是走纯静态文件 + 前端 JS 异步 fetch 之后再设置——避免"先按 dark 主题渲染完，
// 过一下才切换成 warm"的主题闪烁（FOUC）。只处理 public/ 目录下的一级 *.html 文件，
// 用 path.basename 防止请求路径里带 ../ 之类的穿越尝试。
app.get(/^\/[^/]+\.html$/, (req, res, next) => {
  const filePath = path.join(PUBLIC_DIR, path.basename(req.path));
  fs.readFile(filePath, 'utf-8', (err, html) => {
    if (err) return next();
    let output = html.replace('<html lang="zh-CN">', `<html lang="zh-CN" data-theme="${config.THEME}">`);

    // 登录页标题（<title> + 页面上可见的 <h1>）直接在服务端替换成 .env 里配置的标题，
    // 而不是等页面加载完再由 JS 改一遍——避免"先显示默认文案、一瞬间又变成自定义文案"的
    // 二次闪烁。两个登录页里这两处都是用默认值写死的占位符，换成别的标题时这里才会真的
    // 发生替换，默认值不改的话就是原样输出。
    const pageName = path.basename(req.path);
    if (pageName === 'login.html') {
      const escapedTitle = escapeHtmlForTemplate(config.LOGIN_TITLE);
      output = output
        .replace('<title>请输入访问密码</title>', `<title>${escapedTitle}</title>`)
        .replace('>请输入访问密码</h1>', `>${escapedTitle}</h1>`);
    } else if (pageName === 'mdedit-login.html') {
      const escapedTitle = escapeHtmlForTemplate(config.MDEDIT_LOGIN_TITLE);
      output = output
        .replace('<title>编辑器访问密码</title>', `<title>${escapedTitle}</title>`)
        .replace('>编辑器访问密码</h1>', `>${escapedTitle}</h1>`);
    }

    res.set('Content-Type', 'text/html; charset=utf-8');
    res.set('Cache-Control', 'no-cache');
    res.send(output);
  });
});

app.use(express.static(PUBLIC_DIR, { index: false }));

app.use((req, res) => {
  res.status(404).json({ error: '页面或资源不存在' });
});

app.listen(config.PORT, () => {
  console.log(`${config.SITE_NAME} (${config.SITE_NAME_EN}) 服务已启动: http://localhost:${config.PORT}`);
  console.log(`源目录: ${config.SOURCE_DIR}`);
  console.log(`运行模式: ${config.NODE_ENV}`);
  if (auth.isEnabled()) {
    console.log('已启用访问密码保护（自定义登录页 + Cookie 会话）');
  }
  if (editorAuth.isEnabled()) {
    console.log('已启用 Markdown 编辑器（独立密码保护，/mdedit.html）');
  }
  checkFfmpegAvailable();

  cleanupOrphanedThumbnails();
  setInterval(cleanupOrphanedThumbnails, 24 * 60 * 60 * 1000).unref();
});
