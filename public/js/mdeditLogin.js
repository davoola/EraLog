const form = document.getElementById('loginForm');
const passwordInput = document.getElementById('passwordInput');
const errorEl = document.getElementById('loginError');
const titleEl = document.getElementById('loginTitle');

// 编辑器登录页标题（.env 的 MDEDIT_LOGIN_TITLE）已经由服务端直接写进了返回的 HTML 里
// （见 server.js），这里只是防御性兜底，复用 siteConfig.js 已经发起的那一次
// /api/site-config 请求，不再重复发起一次一模一样的网络请求。
(window.ERALOG_CONFIG_READY || Promise.resolve({})).then((config) => {
  if (config && config.mdeditLoginTitle) {
    titleEl.textContent = config.mdeditLoginTitle;
    document.title = config.mdeditLoginTitle;
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorEl.hidden = true;

  const password = passwordInput.value;
  if (!password) return;

  try {
    const res = await fetch('/api/mdedit-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });

    if (res.ok) {
      const redirect = getQueryParam('redirect');
      const safeRedirect = redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/mdedit.html';
      window.location.href = safeRedirect;
      return;
    }

    const data = await res.json().catch(() => ({}));
    errorEl.textContent = data.error || '密码不正确';
    errorEl.hidden = false;
    passwordInput.value = '';
    passwordInput.focus();
  } catch {
    errorEl.textContent = '网络错误，请重试';
    errorEl.hidden = false;
  }
});
