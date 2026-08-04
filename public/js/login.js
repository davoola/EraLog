const form = document.getElementById('loginForm');
const passwordInput = document.getElementById('passwordInput');
const errorEl = document.getElementById('loginError');
const titleEl = document.getElementById('loginTitle');

// 登录页标题（.env 的 LOGIN_TITLE）已经由服务端直接写进了返回的 HTML 里（见 server.js），
// 正常情况下这里不需要再做什么；这行只是防御性兜底——万一某种部署场景下服务端注入没生效，
// 复用 siteConfig.js already 发起的那一次 /api/site-config 请求（ERALOG_CONFIG_READY），
// 不再重复发起一次一模一样的网络请求。
(window.ERALOG_CONFIG_READY || Promise.resolve({})).then((config) => {
  if (config && config.loginTitle) {
    titleEl.textContent = config.loginTitle;
    document.title = config.loginTitle;
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorEl.hidden = true;

  const password = passwordInput.value;
  if (!password) return;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });

    if (res.ok) {
      const redirect = getQueryParam('redirect');
      const safeRedirect = redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/index.html';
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
