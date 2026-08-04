// 统一的 Markdown 渲染层：基于本地打包的 markdown-it（见 public/vendor/），取代早期
// 手写的 public/js/markdown.js 解析器。全站所有渲染 Markdown 的地方（阅读弹层、纪元
// 简介、视频说明文字、编辑器实时预览）都走这一份逻辑，保证同一段 Markdown 在哪里显示
// 出来的效果都一样。所有第三方库都是本地文件，不需要任何公网访问。
//
// 覆盖标准 CommonMark/GFM 语法（标题、粗斜体、删除线、列表、表格、代码块、引用、链接、
// 图片……markdown-it 核心自带），并且额外支持：
//   - 任务列表 "- [ ] xxx" / "- [x] xxx"：渲染后做一次 DOM 后处理，替换成禁用态 checkbox；
//   - 数学公式 $...$ / $$...$$：复用 katexLoader.js 的 KaTeX auto-render；
//   - Mermaid 流程图/时序图/甘特图：```mermaid 代码块渲染成 <div class="mermaid">；
//   - 原始 HTML（<details>/<summary> 等）：开启 markdown-it 的 html 选项，渲染结果统一
//     过一遍 DOMPurify 消毒，挡掉 <script>/on* 事件/javascript: 链接等注入手法，只放行
//     结构性标签；
//   - 表情 :smile: 之类的 GitHub 风格短代码；
//   - 提示框 ::: tip / ::: warning / ::: danger / ::: note / ::: info ... :::；
//   - 脚注 [^1] 引用 + [^1]: 内容 定义。
//
// 依赖 assetLoader.js 提供的 loadScriptTag/loadStylesheetTag，以及 katexLoader.js
// 提供的 renderMathIfAvailable。

let mdItInstance = null;
let mdItLoadPromise = null;
let mermaidLoadPromise = null;
let purifyLoadPromise = null;

function escapeHtmlForMd(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttrForMd(str) {
  return escapeHtmlForMd(str).replace(/'/g, '&#39;');
}

// ---- 常用 GitHub 风格表情短代码（够用为主，没有追求收录全部几千个） ----
const EMOJI_MAP = {
  smile: '😄', laughing: '😆', blush: '😊', smiley: '😃', relaxed: '☺️',
  wink: '😉', heart_eyes: '😍', kissing_heart: '😘', yum: '😋', stuck_out_tongue: '😛',
  sunglasses: '😎', thinking: '🤔', neutral_face: '😐', expressionless: '😑', no_mouth: '😶',
  worried: '😟', frowning: '☹️', cry: '😢', sob: '😭', tired_face: '😫',
  angry: '😠', rage: '😡', triumph: '😤', sleepy: '😪', sleeping: '😴',
  scream: '😱', confused: '😕', astonished: '😲', flushed: '😳', persevere: '😣',
  joy: '😂', rofl: '🤣', slight_smile: '🙂', upside_down: '🙃', hugs: '🤗',
  thumbsup: '👍', thumbsdown: '👎', clap: '👏', pray: '🙏', wave: '👋',
  ok_hand: '👌', muscle: '💪', point_right: '👉', point_left: '👈', point_up: '👆',
  point_down: '👇', raised_hands: '🙌', v: '✌️', fist: '✊', handshake: '🤝',
  heart: '❤️', broken_heart: '💔', two_hearts: '💕', sparkling_heart: '💖', heartbeat: '💓',
  star: '⭐', star2: '🌟', sparkles: '✨', fire: '🔥', boom: '💥',
  tada: '🎉', confetti_ball: '🎊', gift: '🎁', balloon: '🎈', trophy: '🏆',
  medal: '🏅', crown: '👑', gem: '💎', rocket: '🚀', airplane: '✈️',
  car: '🚗', bike: '🚲', house: '🏠', school: '🏫', hospital: '🏥',
  sun: '☀️', moon: '🌙', cloud: '☁️', rainbow: '🌈', snowflake: '❄️',
  umbrella: '☂️', zap: '⚡', droplet: '💧', ocean: '🌊', leaves: '🍃',
  cherry_blossom: '🌸', four_leaf_clover: '🍀', maple_leaf: '🍁', sunflower: '🌻', rose: '🌹',
  apple: '🍎', banana: '🍌', watermelon: '🍉', grapes: '🍇', strawberry: '🍓',
  pizza: '🍕', hamburger: '🍔', cake: '🍰', birthday: '🎂', coffee: '☕',
  tea: '🍵', beer: '🍺', cocktail: '🍹', candy: '🍬', cookie: '🍪',
  dog: '🐶', cat: '🐱', panda_face: '🐼', koala: '🐨', rabbit: '🐰',
  bear: '🐻', tiger: '🐯', lion: '🦁', fox_face: '🦊', unicorn: '🦄',
  bird: '🐦', penguin: '🐧', fish: '🐟', butterfly: '🦋', bee: '🐝',
  book: '📖', books: '📚', memo: '📝', pencil2: '✏️', bulb: '💡',
  bookmark: '🔖', pushpin: '📌', paperclip: '📎', link: '🔗', mag: '🔍',
  lock: '🔒', unlock: '🔓', key: '🔑', hammer: '🔨', wrench: '🔧',
  gear: '⚙️', warning: '⚠️', no_entry: '⛔', question: '❓', exclamation: '❗',
  white_check_mark: '✅', heavy_check_mark: '✔️', x: '❌', o: '⭕', red_circle: '🔴',
  green_circle: '🟢', blue_circle: '🔵', yellow_circle: '🟡', black_circle: '⚫', white_circle: '⚪',
  100: '💯', arrow_right: '➡️', arrow_left: '⬅️', arrow_up: '⬆️', arrow_down: '⬇️',
  eyes: '👀', speech_balloon: '💬', bell: '🔔', hourglass: '⌛', alarm_clock: '⏰',
  calendar: '📅', camera: '📷', phone: '📱', computer: '💻', email: '📧',
  package: '📦', mailbox: '📬', money_with_wings: '💸', moneybag: '💰', chart_with_upwards_trend: '📈',
  baby: '👶', family: '👨‍👩‍👧‍👦', flag_cn: '🇨🇳', earth_asia: '🌏', musical_note: '🎵',
};

// ---- KaTeX 加载失败时，让公式文本至少不会显得"整个渲染坏了" ----
async function getKatexReady() {
  if (window.renderMathIfAvailable) return true;
  return false;
}

// ---- markdown-it 主体加载 + 配置 ----
function ensureMarkdownItLoaded() {
  if (mdItInstance) return Promise.resolve(mdItInstance);
  if (mdItLoadPromise) return mdItLoadPromise;

  mdItLoadPromise = loadScriptTag('/vendor/markdown-it/markdown-it.min.js')
    .then(() => {
      const MarkdownIt = window.markdownit;
      const md = MarkdownIt({
        html: true, // 允许 <details>/<summary> 等结构性 HTML 透传，渲染结果统一走 DOMPurify 消毒
        linkify: true, // 自动把裸 URL 转成可点击链接
        breaks: false, // 单个换行不强制转成 <br>，遵循标准 CommonMark 段落规则
        typographer: true, // 智能标点（引号/省略号等）
      });

      registerFenceRule(md);
      registerTableWrap(md);
      registerImageClass(md);
      registerLegacyClasses(md);
      registerAdmonitions(md);
      registerEmoji(md);

      mdItInstance = md;
      return md;
    })
    .catch((err) => {
      mdItLoadPromise = null; // 允许下次重试，而不是永久卡在失败状态
      console.error('[EraLog] markdown-it 加载失败，Markdown 内容将退化为纯文本显示:', err);
      throw err;
    });
  return mdItLoadPromise;
}

// Mermaid 流程图：把语言标记为 mermaid 的代码块，改成 <div class="mermaid">原始代码</div>，
// 交给 mermaid.js 在渲染后处理；其它语言的代码块保持"外层包一个可点击复制按钮的容器"样式
// （.md-code-block-wrap，和之前手写解析器生成的结构保持一致，已有 CSS/复制按钮交互不用重写）。
function registerFenceRule(md) {
  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const info = (token.info || '').trim();
    const lang = info.toLowerCase();
    if (lang === 'mermaid') {
      return `<div class="mermaid">${escapeHtmlForMd(token.content)}</div>`;
    }
    const firstWord = info.split(/\s+/)[0];
    const langClass = firstWord ? ` class="language-${escapeHtmlForMd(firstWord)}"` : '';
    return `<div class="md-code-block-wrap"><button type="button" class="md-copy-btn">复制</button>`
      + `<pre class="md-code-block"><code${langClass}>${escapeHtmlForMd(token.content)}</code></pre></div>`;
  };
}

// 表格额外包一层可横向滚动的容器
function registerTableWrap(md) {
  const defaultTableOpen = md.renderer.rules.table_open
    || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.table_open = (tokens, idx, options, env, self) => {
    tokens[idx].attrJoin('class', 'md-table');
    return `<div class="md-table-wrap">${defaultTableOpen(tokens, idx, options, env, self)}`;
  };
  const defaultTableClose = md.renderer.rules.table_close
    || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.table_close = (tokens, idx, options, env, self) => (
    `${defaultTableClose(tokens, idx, options, env, self)}</div>`
  );
}

// 图片加上 md-image class（控制最大宽度/圆角/间距）
function registerImageClass(md) {
  const defaultImage = md.renderer.rules.image
    || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    tokens[idx].attrJoin('class', 'md-image');
    return defaultImage(tokens, idx, options, env, self);
  };
}

// 标题/引用/列表/分隔线/段落统一补上旧解析器用过的 class 名，页面上一整套现成的排版样式
// （阅读弹层的书卷主题、纪元简介卡片、编辑器预览栏……）都是按这些 class 写的
function registerLegacyClasses(md) {
  md.core.ruler.push('eralog_legacy_classes', (state) => {
    state.tokens.forEach((token) => {
      switch (token.type) {
        case 'heading_open':
          token.attrJoin('class', 'md-heading');
          break;
        case 'blockquote_open':
          token.attrJoin('class', 'md-quote');
          break;
        case 'bullet_list_open':
        case 'ordered_list_open':
          token.attrJoin('class', 'md-list');
          break;
        case 'hr':
          token.attrJoin('class', 'md-hr');
          break;
        case 'paragraph_open':
          token.attrJoin('class', 'md-p');
          break;
        default:
          break;
      }
    });
  });
}

// 提示框：::: tip / ::: warning / ::: danger / ::: note / ::: info ... :::
// 支持自定义标题（::: tip 自定义标题），内容按正常 Markdown 块级语法递归解析
// （所以里面能再写列表、代码块、加粗之类的），不是简单地把整块当纯文本包一层。
const ADMONITION_TYPES = {
  tip: { label: 'PRO TIP', icon: '💡' },
  note: { label: 'NOTE', icon: '📝' },
  warning: { label: 'WARNING', icon: '⚠️' },
  danger: { label: 'DANGER', icon: '🚫' },
  info: { label: 'INFO', icon: 'ℹ️' },
};
function registerAdmonitions(md) {
  md.block.ruler.before('fence', 'eralog_admonition', (state, startLine, endLine, silent) => {
    const startPos = state.bMarks[startLine] + state.tShift[startLine];
    const maxPos = state.eMarks[startLine];
    const lineText = state.src.slice(startPos, maxPos);

    const openMatch = lineText.match(/^:::\s*(\w+)\s*(.*)$/);
    if (!openMatch) return false;
    const type = openMatch[1].toLowerCase();
    const info = ADMONITION_TYPES[type];
    if (!info) return false;

    let nextLine = startLine + 1;
    let found = false;
    for (; nextLine < endLine; nextLine++) {
      const pos = state.bMarks[nextLine] + state.tShift[nextLine];
      const max = state.eMarks[nextLine];
      if (state.src.slice(pos, max).trim() === ':::') {
        found = true;
        break;
      }
    }
    if (!found) return false;
    if (silent) return true;

    const customTitle = openMatch[2].trim();
    const titleText = customTitle || info.label;

    const openToken = state.push('eralog_admonition_open', 'div', 1);
    openToken.attrSet('class', `md-admonition md-admonition-${type}`);
    openToken.map = [startLine, nextLine];

    state.push('eralog_admonition_title_open', 'div', 1).attrSet('class', 'md-admonition-title');
    const titleInline = state.push('inline', '', 0);
    titleInline.content = `${info.icon} ${titleText}`;
    titleInline.children = [];
    state.push('eralog_admonition_title_close', 'div', -1);

    state.md.block.tokenize(state, startLine + 1, nextLine);

    state.push('eralog_admonition_close', 'div', -1);

    state.line = nextLine + 1;
    return true;
  });

  md.renderer.rules.eralog_admonition_open = (tokens, idx) => `<${tokens[idx].tag} class="${tokens[idx].attrGet('class')}">\n`;
  md.renderer.rules.eralog_admonition_close = (tokens, idx) => `</${tokens[idx].tag}>\n`;
  md.renderer.rules.eralog_admonition_title_open = (tokens, idx) => `<div class="${tokens[idx].attrGet('class')}">`;
  md.renderer.rules.eralog_admonition_title_close = () => '</div>\n';
}

// 表情短代码 :smile: -> 😄，认不出的短代码原样保留文本，不当错误处理
function registerEmoji(md) {
  md.inline.ruler.after('emphasis', 'eralog_emoji', (state, silent) => {
    const start = state.pos;
    if (state.src.charCodeAt(start) !== 0x3a) return false; // ':'
    const match = /^:([a-zA-Z0-9_+-]+):/.exec(state.src.slice(start));
    if (!match) return false;
    const emoji = EMOJI_MAP[match[1]];
    if (!emoji) return false;
    if (!silent) {
      const token = state.push('text', '', 0);
      token.content = emoji;
    }
    state.pos += match[0].length;
    return true;
  });
}

// ---- 脚注：[^id] 引用 + [^id]: 内容 定义 ----
// markdown-it 核心不认识这个写法，这里在喂给 markdown-it 之前先对原始文本做一次
// 预处理：抠出脚注定义、把引用替换成一个 <sup><a> 角标（此时 html:true 已经开启，
// 这段小 HTML 片段会被正常透传，等最后 DOMPurify 消毒时一并校验），文末追加一个
// 脚注列表。为了不误伤代码块里长得像脚注定义的文本，处理前先把围栏代码块整体
// "挖空"占位，处理完再放回去。
function extractFootnotes(rawText) {
  const codeBlocks = [];
  let masked = rawText.replace(/(^|\n)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\2(?=\n|$)/g, (match) => {
    const idx = codeBlocks.length;
    codeBlocks.push(match);
    return `\u0000CODEBLOCK${idx}\u0000`;
  });

  const footnotes = new Map();
  masked = masked.replace(/^\[\^([^\]\s]+)\]:[ \t]*(.+)$/gm, (m, id, content) => {
    footnotes.set(id, content.trim());
    return '';
  });

  const footnoteOrder = [];
  masked = masked.replace(/\[\^([^\]\s]+)\]/g, (m, id) => {
    if (!footnotes.has(id)) return m; // 没有对应定义，当普通文本保留，不强行处理
    let num = footnoteOrder.indexOf(id);
    if (num === -1) {
      footnoteOrder.push(id);
      num = footnoteOrder.length - 1;
    }
    const n = num + 1;
    const safeId = escapeAttrForMd(id);
    return `<sup class="md-footnote-ref"><a href="#eralog-fn-${safeId}" id="eralog-fnref-${safeId}">${n}</a></sup>`;
  });

  masked = masked.replace(/\u0000CODEBLOCK(\d+)\u0000/g, (m, idx) => codeBlocks[Number(idx)]);

  let footnoteHtml = '';
  if (footnoteOrder.length) {
    const items = footnoteOrder.map((id) => {
      const safeId = escapeAttrForMd(id);
      return `<li id="eralog-fn-${safeId}">${escapeHtmlForMd(footnotes.get(id))} `
        + `<a href="#eralog-fnref-${safeId}" class="md-footnote-backref">↩</a></li>`;
    }).join('');
    footnoteHtml = `<hr class="md-footnote-divider"><ol class="md-footnotes">${items}</ol>`;
  }

  return { text: masked, footnoteHtml };
}

// ---- DOMPurify：因为开了 markdown-it 的 html:true（为了让 <details> 这类结构性标签能用），
// 渲染结果必须过一遍消毒，挡掉 <script>、on* 事件属性、javascript: 链接等注入手法，
// 只允许常见的安全标签/属性通过（含 <details>/<summary> 和站内自己用到的 class/id）。 ----
function ensurePurifyLoaded() {
  if (window.DOMPurify) return Promise.resolve(window.DOMPurify);
  if (purifyLoadPromise) return purifyLoadPromise;

  purifyLoadPromise = loadScriptTag('/vendor/dompurify/purify.min.js')
    .then(() => window.DOMPurify)
    .catch((err) => {
      purifyLoadPromise = null;
      console.error('[EraLog] DOMPurify 加载失败:', err);
      throw err;
    });
  return purifyLoadPromise;
}

function sanitizeHtml(html) {
  return ensurePurifyLoaded().then((DOMPurify) => DOMPurify.sanitize(html, {
    ADD_TAGS: ['details', 'summary'],
    ADD_ATTR: ['id', 'class', 'target', 'rel'],
  }));
}

function ensureMermaidLoaded() {
  if (window.mermaid) return Promise.resolve(window.mermaid);
  if (mermaidLoadPromise) return mermaidLoadPromise;

  mermaidLoadPromise = loadScriptTag('/vendor/mermaid/mermaid.min.js')
    .then(() => {
      if (window.mermaid) {
        window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
      }
      return window.mermaid;
    })
    .catch((err) => {
      // 加载失败就跳过流程图渲染（保留原始代码块文本），不影响其余正文显示，
      // 但把错误打到控制台，方便定位问题。
      console.error('[EraLog] Mermaid 加载失败，流程图将不会被渲染:', err);
      return null;
    });
  return mermaidLoadPromise;
}

// 任务列表后处理："- [ ] xxx" 这种写法 markdown-it 核心会当成普通列表项，
// 列表项文本节点开头保留着字面的 "[ ] " / "[x] "；这里扫一遍渲染完的 DOM，
// 把匹配的开头替换成一个禁用态的 checkbox，让它看起来/读起来像个任务列表。
function enhanceTaskLists(container) {
  container.querySelectorAll('li').forEach((li) => {
    const firstChild = li.firstChild;
    if (!firstChild || firstChild.nodeType !== Node.TEXT_NODE) return;
    const m = firstChild.textContent.match(/^\s*\[( |x|X)\]\s+/);
    if (!m) return;
    const checked = m[1].toLowerCase() === 'x';
    firstChild.textContent = firstChild.textContent.slice(m[0].length);
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.disabled = true;
    checkbox.checked = checked;
    checkbox.className = 'md-task-checkbox';
    li.insertBefore(checkbox, firstChild);
    li.classList.add('md-task-item');
  });
}

function renderMermaidIfPresent(container) {
  const nodes = container.querySelectorAll('.mermaid');
  if (!nodes.length) return;
  ensureMermaidLoaded().then((mermaid) => {
    if (!mermaid) return;
    try {
      mermaid.run({ nodes: Array.from(container.querySelectorAll('.mermaid')) });
    } catch (err) {
      console.error('Mermaid 渲染失败:', err);
    }
  });
}

// 代码块右上角的"复制"按钮：用事件委托挂在 document 上一次，不管代码块渲染在哪个
// 容器里（阅读弹层、纪元简介、编辑器预览……）都能点，不用每个调用方各自再接一遍。
async function copyCodeFromButton(button) {
  const wrap = button.closest('.md-code-block-wrap');
  const codeEl = wrap && wrap.querySelector('code');
  if (!codeEl) return;

  const text = codeEl.textContent;
  const originalLabel = button.textContent;

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    button.textContent = '已复制';
    button.classList.add('copied');
  } catch {
    button.textContent = '复制失败';
  }

  setTimeout(() => {
    button.textContent = originalLabel;
    button.classList.remove('copied');
  }, 1500);
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('.md-copy-btn');
  if (btn) copyCodeFromButton(btn);

  // 可折叠的 <summary> 本身浏览器原生就能点击展开/收起，这里不需要额外 JS。
});

// 把一段 Markdown 原始文本渲染进某个容器：脚注预处理、markdown-it 渲染、DOMPurify 消毒、
// 设置好 HTML、处理任务列表 checkbox、触发 Mermaid 流程图和 KaTeX 公式渲染（这两步都是
// 异步、按需加载库之后才生效，不阻塞先把文字内容显示出来）。这是全站统一使用的入口函数。
async function renderMarkdownInto(container, rawText) {
  const { text, footnoteHtml } = extractFootnotes(rawText || '');

  let html;
  try {
    const md = await ensureMarkdownItLoaded();
    html = md.render(text) + footnoteHtml;
  } catch {
    // markdown-it 加载失败（比如 vendor 目录被误删）：退化成纯文本展示，
    // 至少内容本身还能读，不会白屏一片空白。
    container.textContent = rawText || '';
    return;
  }

  try {
    html = await sanitizeHtml(html);
  } catch {
    // DOMPurify 加载失败：为了安全起见，宁可退化成纯文本也不要把未消毒的 HTML
    // （可能含 <script>/事件属性等）直接塞进页面。
    container.textContent = rawText || '';
    return;
  }

  container.innerHTML = html;
  enhanceTaskLists(container);
  renderMermaidIfPresent(container);
  if (window.renderMathIfAvailable) {
    window.renderMathIfAvailable(container);
  }
}
