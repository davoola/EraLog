# 第三方库说明

这个目录下的文件是从 npm 官方发布包里原样提取的浏览器可用构建产物（`dist/` 目录下的
`.min.js`/`.min.css`），随项目一起打包分发，好让 EraLog 在完全没有公网访问权限的环境
（比如纯内网 NAS）里也能正常使用 Markdown 渲染、数学公式、流程图这些功能，不依赖任何
外部 CDN。

| 目录 | 库 | 版本 | 许可证 | 主页 |
|---|---|---|---|---|
| `markdown-it/` | [markdown-it](https://github.com/markdown-it/markdown-it) | 14.1.0 | MIT | — |
| `katex/` | [KaTeX](https://katex.org) | 0.16.11 | MIT | https://katex.org |
| `mermaid/` | [Mermaid](https://github.com/mermaid-js/mermaid) | 10.9.1 | MIT | — |
| `dompurify/` | [DOMPurify](https://github.com/cure53/DOMPurify) | 3.1.6 | MPL-2.0 OR Apache-2.0 | https://github.com/cure53/DOMPurify |

升级版本的方法：去对应库的 npm 页面下载新版本的 `dist` 产物，替换这里对应的文件即可
（KaTeX 记得连 `fonts/` 目录一起换）。
