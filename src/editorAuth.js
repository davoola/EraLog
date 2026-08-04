const { createAuthScope } = require('./auth');
const config = require('./config');

// Markdown 编辑器是一个能往 SOURCE_DIR 里写文件的功能，风险比只读的相册浏览高得多，
// 所以给它单独一套密码 + 会话（和站点整体的 ACCESS_PASSWORD 完全独立，两边可以
// 各自开关、各自登录），作为在站点密码之上再加的一层门槛，而不是替代站点密码。
const editorAuth = createAuthScope({
  cookieName: 'eralog_editor_session',
  getPassword: () => config.MDEDIT_PASSWORD,
  loginPageUrl: '/mdedit-login.html',
  publicPaths: new Set(['/mdedit-login.html', '/api/mdedit-auth/login', '/api/mdedit-auth/logout', '/api/site-config']),
  publicPrefixes: ['/css/', '/js/', '/images/', '/favicon.ico'],
});

module.exports = editorAuth;
