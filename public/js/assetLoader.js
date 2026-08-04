// 通用的"加载一个 <script>/<link> 标签，返回 Promise"工具。katexLoader.js /
// markdownRender.js 用它来按需加载本地 vendor 目录下的第三方库文件
// （markdown-it / KaTeX / Mermaid / DOMPurify，见 public/vendor/README.md），
// 不依赖任何外部 CDN，完全离线环境也能正常工作。

function loadScriptTag(src) {
  return new Promise((resolve, reject) => {
    // 同一个脚本已经加载过就不重复插入
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`脚本加载失败: ${src}`));
    document.head.appendChild(s);
  });
}

function loadStylesheetTag(href) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`link[href="${href}"]`)) {
      resolve();
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`样式表加载失败: ${href}`));
    document.head.appendChild(link);
  });
}
