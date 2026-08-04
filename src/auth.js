const crypto = require('crypto');
const config = require('./config');

// 手写一个极简 Cookie 解析（只需要读自己这几个 Cookie，不必引入额外依赖）
function parseCookies(req) {
  const header = req.headers.cookie;
  const result = {};
  if (!header) return result;
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(value);
  });
  return result;
}

function getClientIp(req) {
  return req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
}

// 判断这是不是一次"浏览器整页导航"（地址栏输入/点链接跳转），而不是页面内部发起的
// fetch/XHR API 调用——不用 Accept 请求头猜（大部分 fetch() 调用默认也是 Accept: */*，
// 猜不准，会把 API 请求误判成导航从而返回 302 而不是期望的 401 JSON），而是直接按本
// 项目自己的 URL 结构判断：根路径或 *.html 就是页面，其它都是资源/接口。
function isPageNavigation(req) {
  return req.method === 'GET' && /^\/([^/]+\.html)?$/.test(req.path);
}

// ---- 通用的"密码保护作用域"工厂 ----
// 整个站点的访问密码（ACCESS_PASSWORD）和 Markdown 编辑器的独立密码（MDEDIT_PASSWORD）
// 需要完全独立的会话（各自的 Cookie、各自的内存 session 表、各自的登录失败限流），
// 但除了密码/Cookie 名不一样之外，其余逻辑（限流规则、Cookie 读写、会话校验、
// 中间件行为）是一模一样的，所以抽成一个工厂函数，每个作用域调用一次生成一份独立实例。
function createAuthScope({ cookieName, getPassword, loginPageUrl, publicPaths, publicPrefixes = [] }) {
  const sessions = new Map(); // token -> 过期时间戳（毫秒）
  const loginAttempts = new Map(); // ip -> { count, firstAt }

  const MAX_ATTEMPTS = 10;
  const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
  const LOCKOUT_MS = 15 * 60 * 1000;
  // 没设置有效期（会话 Cookie）时，服务端仍然给 token 一个兜底上限，避免内存里堆积
  // 永远不过期的 token；尽量贴近"关闭浏览器就该失效"的语义，不设太长。
  const FALLBACK_SERVER_TTL_MS = 2 * 60 * 60 * 1000;

  function isEnabled() {
    return Boolean(getPassword());
  }

  function verifyPassword(password) {
    if (typeof password !== 'string') return false;
    const expected = getPassword();
    const a = Buffer.from(password);
    const b = Buffer.from(expected);
    // 长度不同直接判负，但要先经过一次定长比较再返回，避免长度差异本身通过响应时间被观测到
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  function createSession() {
    const token = crypto.randomBytes(24).toString('hex');
    const ttlMs = config.SESSION_EXPIRE_DAYS > 0 ? config.SESSION_EXPIRE_DAYS * 86400 * 1000 : FALLBACK_SERVER_TTL_MS;
    sessions.set(token, Date.now() + ttlMs);
    return token;
  }

  function isValidToken(token) {
    if (!token || !sessions.has(token)) return false;
    const expiresAt = sessions.get(token);
    if (Date.now() > expiresAt) {
      sessions.delete(token);
      return false;
    }
    return true;
  }

  function destroySession(token) {
    if (token) sessions.delete(token);
  }

  function cleanupExpiredSessions() {
    const now = Date.now();
    for (const [token, expiresAt] of sessions) {
      if (now > expiresAt) sessions.delete(token);
    }
  }

  function isLockedOut(ip) {
    const entry = loginAttempts.get(ip);
    if (!entry) return false;
    const now = Date.now();
    if (entry.count >= MAX_ATTEMPTS && now - entry.firstAt < LOCKOUT_MS) {
      return true;
    }
    if (now - entry.firstAt > Math.max(ATTEMPT_WINDOW_MS, LOCKOUT_MS)) {
      loginAttempts.delete(ip);
    }
    return false;
  }

  function recordLoginFailure(ip) {
    const now = Date.now();
    const entry = loginAttempts.get(ip);
    if (!entry || now - entry.firstAt > ATTEMPT_WINDOW_MS) {
      loginAttempts.set(ip, { count: 1, firstAt: now });
    } else {
      entry.count += 1;
    }
  }

  function clearLoginAttempts(ip) {
    loginAttempts.delete(ip);
  }

  function cleanupStaleLoginAttempts() {
    const now = Date.now();
    const staleAfter = Math.max(ATTEMPT_WINDOW_MS, LOCKOUT_MS);
    for (const [ip, entry] of loginAttempts) {
      if (now - entry.firstAt > staleAfter) loginAttempts.delete(ip);
    }
  }

  setInterval(() => {
    cleanupExpiredSessions();
    cleanupStaleLoginAttempts();
  }, 60 * 60 * 1000).unref();

  function isPublicPath(pathname) {
    if (publicPaths.has(pathname)) return true;
    return publicPrefixes.some((prefix) => pathname.startsWith(prefix));
  }

  function setSessionCookie(res, token) {
    const parts = [`${cookieName}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
    if (config.SESSION_EXPIRE_DAYS > 0) {
      parts.push(`Max-Age=${config.SESSION_EXPIRE_DAYS * 86400}`);
    }
    // 生产环境（NODE_ENV=production）通常跑在 HTTPS 反代后面，加 Secure 更安全；
    // 开发环境本地 http://localhost 访问，加了 Secure 反而会导致 Cookie 写不进去。
    if (config.isProduction) {
      parts.push('Secure');
    }
    // 用 append 而不是 set：同一个响应里可能既要设置站点会话 Cookie 又要设置编辑器
    // 会话 Cookie（两个独立作用域各自登录一次），set 会覆盖掉前一个。
    const existing = res.getHeader('Set-Cookie');
    const next = existing ? (Array.isArray(existing) ? [...existing, parts.join('; ')] : [existing, parts.join('; ')]) : parts.join('; ');
    res.setHeader('Set-Cookie', next);
  }

  function clearSessionCookie(res) {
    const cleared = `${cookieName}=; Path=/; HttpOnly; Max-Age=0`;
    const existing = res.getHeader('Set-Cookie');
    const next = existing ? (Array.isArray(existing) ? [...existing, cleared] : [existing, cleared]) : cleared;
    res.setHeader('Set-Cookie', next);
  }

  // Express 中间件：密码未设置时完全不生效。设置了的话，除了这个作用域自己的公开路径外，
  // 其它请求都要求带有效的会话 Cookie；浏览器直接导航时未登录会跳到这个作用域自己的登录页，
  // 其它请求（API/接口调用）返回 401 JSON。
  function requireAuth(req, res, next) {
    if (!isEnabled()) return next();
    if (isPublicPath(req.path)) return next();

    const cookies = parseCookies(req);
    if (isValidToken(cookies[cookieName])) return next();

    if (isPageNavigation(req)) {
      const redirectTo = encodeURIComponent(req.originalUrl || '/');
      return res.redirect(`${loginPageUrl}?redirect=${redirectTo}`);
    }
    return res.status(401).json({ error: '未登录或登录已过期' });
  }

  return {
    isEnabled,
    verifyPassword,
    createSession,
    destroySession,
    setSessionCookie,
    clearSessionCookie,
    requireAuth,
    isLockedOut,
    recordLoginFailure,
    clearLoginAttempts,
    cookieName,
  };
}

// ---- 站点整体的访问密码作用域（ACCESS_PASSWORD）----
const site = createAuthScope({
  cookieName: 'eralog_session',
  getPassword: () => config.ACCESS_PASSWORD,
  loginPageUrl: '/login.html',
  publicPaths: new Set(['/login.html', '/api/auth/login', '/api/auth/logout', '/api/site-config']),
  publicPrefixes: ['/css/', '/js/', '/images/', '/favicon.ico'],
});

module.exports = {
  createAuthScope,
  parseCookies,
  getClientIp,
  // 为了不破坏 server.js 现有的 `const auth = require('./auth'); auth.xxx()` 调用方式，
  // 站点作用域的方法直接摊平导出在顶层（等价于原来那份专属 auth.js 的公开接口）。
  isEnabled: site.isEnabled,
  verifyPassword: site.verifyPassword,
  createSession: site.createSession,
  destroySession: site.destroySession,
  setSessionCookie: site.setSessionCookie,
  clearSessionCookie: site.clearSessionCookie,
  requireAuth: site.requireAuth,
  isLockedOut: site.isLockedOut,
  recordLoginFailure: site.recordLoginFailure,
  clearLoginAttempts: site.clearLoginAttempts,
  COOKIE_NAME: site.cookieName,
};
