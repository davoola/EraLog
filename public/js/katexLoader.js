// KaTeX 按需加载 + 渲染：只有真正需要展示可能含公式的内容时才拉取（阅读弹层打开时、
// 播放页渲染视频说明文字时、编辑器实时预览时），不影响首屏加载速度。
// 从 /vendor/katex/ 本地加载（随项目一起打包分发，不依赖任何外部 CDN/公网访问），
// 依赖 cdnLoader.js 提供的 loadScriptTag/loadStylesheetTag。

let katexLoadPromise = null;
function ensureKatexLoaded() {
  if (window.renderMathInElement) return Promise.resolve();
  if (katexLoadPromise) return katexLoadPromise;

  katexLoadPromise = loadStylesheetTag('/vendor/katex/katex.min.css')
    .then(() => loadScriptTag('/vendor/katex/katex.min.js'))
    .then(() => loadScriptTag('/vendor/katex/contrib/auto-render.min.js'))
    .catch((err) => {
      // 加载失败就跳过公式渲染（保留原始 $...$ 文本），不阻塞其余正文正常显示，
      // 但把错误打到控制台，方便在浏览器开发者工具里定位问题
      // （比如 public/vendor/katex/ 目录被误删了）。
      console.error('[EraLog] KaTeX 加载失败，数学公式将不会被渲染（原始 $...$ 文本仍会正常显示）:', err);
    });
  return katexLoadPromise;
}

function renderMathIfAvailable(container) {
  ensureKatexLoaded().then(() => {
    if (window.renderMathInElement) {
      window.renderMathInElement(container, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false },
          { left: '\\[', right: '\\]', display: true },
        ],
        throwOnError: false,
      });
    }
  });
}
