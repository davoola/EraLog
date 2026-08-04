// 从服务器读取 .env 里配置的站点信息，应用到当前页面的标题/品牌文字/页脚年份/主题，
// 并把整份配置暴露成 window.ERALOG_CONFIG_READY（一个 Promise），其它脚本
// （比如 mdReader.js 需要 KaTeX 版本号）可以 await 这个 Promise 复用同一次请求结果，
// 不需要每个脚本各自再请求一次 /api/site-config。
(function () {
  const DEFAULT_CONFIG = {
    siteName: '拾光编年史',
    siteNameEn: 'ERALOG',
    copyrightYear: String(new Date().getFullYear()),
    theme: 'dark',
    katexVersion: '0.16.11',
  };

  async function fetchConfig() {
    try {
      const res = await fetch('/api/site-config');
      if (res.ok) {
        const data = await res.json();
        return { ...DEFAULT_CONFIG, ...data };
      }
    } catch {
      // 静默失败即可：拿不到自定义配置不应该影响页面正常使用，用兜底默认值继续
    }
    return DEFAULT_CONFIG;
  }

  function applyConfig(config) {
    const prefix = document.body.dataset.titlePrefix || '';
    document.title = prefix ? `${prefix} - ${config.siteName}` : config.siteName;

    document.querySelectorAll('[data-site-name]').forEach((el) => {
      el.textContent = config.siteName;
    });
    document.querySelectorAll('[data-site-name-en]').forEach((el) => {
      el.textContent = config.siteNameEn.toUpperCase();
    });
    document.querySelectorAll('[data-copyright-year]').forEach((el) => {
      el.textContent = config.copyrightYear;
    });

    document.documentElement.setAttribute('data-theme', config.theme);

    // 编辑器入口不放在 mdedit.html 自己身上——它用的是自己一套 topbar，没有 .user-area
    // 元素，下面这行天然不会在那个页面插入任何东西。其它页面的顶部导航栏如果本来就有
    // .user-area，就顺手加一个入口，不用记网址。
    if (config.mdeditEnabled) {
      addEditorLink();
    }

    if (config.authEnabled) {
      addLogoutLink();
    }

    return config;
  }

  function addEditorLink() {
    document.querySelectorAll('.user-area').forEach((el) => {
      if (el.querySelector('.editor-entry-link')) return;
      const link = document.createElement('a');
      link.href = '/mdedit.html';
      link.className = 'editor-entry-link';
      link.textContent = '📝 编辑器';
      el.appendChild(link);
    });
  }

  function addLogoutLink() {
    document.querySelectorAll('.user-area').forEach((el) => {
      if (el.querySelector('.logout-link')) return; // 避免重复插入
      const link = document.createElement('a');
      link.href = '#';
      link.className = 'logout-link';
      link.textContent = '退出登录';
      link.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          await fetch('/api/auth/logout', { method: 'POST' });
        } catch {
          // 就算请求失败也直接跳登录页，Cookie 过期后服务端一样会拒绝后续访问
        }
        window.location.href = '/login.html';
      });
      el.appendChild(link);
    });
  }

  window.ERALOG_CONFIG_READY = fetchConfig().then(applyConfig);
})();
