# 拾光编年史 · EraLog

一个把孩子（或任何人）从幼儿园到大学的成长档案——作文、奖状、照片、活动视频——按"人生纪元"整理展示的
私人时间胶囊站点。无需数据库、无需手动上传：只要按约定把文件整理进几个固定命名的文件夹，配置一个源
目录路径，程序就会自动扫描并渲染成一条可以点开细看的时间轴。

默认无需登录，任何能打开这个网址的人都可以直接浏览——请只在你信任的网络环境（局域网、Tailscale/
WireGuard 私人内网等）里部署；如果需要额外一层门槛，可以用 `.env` 里的 `ACCESS_PASSWORD` 启用一个
简单的密码保护（见下文）。

## 核心理念

把 `SOURCE_DIR` 下面的每一个一级子目录当作孩子人生的一个"纪元（Era）"——幼儿园、小学、初中、高中、
大学——首页用一条纵向时间轴呈现这些纪元，顶部是孩子的头像和一段简介。点进任意一个纪元，先看到这个
阶段的文字简介，然后是照片、视频、文档（含可在线阅读的作文），一步到位，不需要再逐层翻文件夹。

几乎所有展示数量、缓存时长、目录命名约定都可以在 `.env` 里配置，不需要改代码——完整列表见下面的
`.env` 字段说明。

## 功能特性

- **首页人物简介**：时间轴上方是一个带淡金色光晕的圆形头像 + 一段介绍文字 + 一条"共 N 个纪元 / N 张
  图片 / N 篇文档 / N 个视频"的统计栏；头像和介绍文字都放在 `SOURCE_DIR` 里（`avatar.png` +
  `profile.md`），不用改任何代码或 HTML
- **全站搜索**：首页搜索框可以跨全部纪元模糊匹配图片/文档/视频的文件名，匹配的关键词会高亮显示；
  每条结果自带直接操作入口——图片"查看"（开 lightbox）、文档"阅读"/"下载"、视频"播放"，不用先跳进
  纪元页再自己找
- **纪元时间轴**：首页是一条纵向时间轴，每个纪元一个节点，圆形图标右下角带序号徽章，显示图标、名字、
  这个纪元下图片/文档/视频的总数；目录名带数字前缀（如 `01_kindergarten`）会被自动按顺序排列，并且
  识别 `kindergarten`/`elementary`/`middle`/`high`/`university` 等关键字（中英文都支持）自动换成好看
  的中文纪元名；如果内置识别不够用，也可以用 `eras.json` 或每个纪元目录下的 `era.json` 显式指定名称
  和图标（见下文）
- **纪元简介**：进入一个纪元后，顶部会直接显示这个纪元 `about.md` 里的内容（书卷质感排版），当作
  这一段人生阶段的开场白，不需要额外点击
- **图片**：纪元详情页默认展示 `Pictures` 文件夹下的前几张图片（数量可配置），标题旁显示"共 N 张 ·
  查看全部"，点击进入独立的全部图片页面；点击任意缩略图打开全屏 lightbox，**lightbox 里可以翻遍这个
  纪元下的全部图片**（不只是首屏展示的那几张），支持方向键 / 移动端左右滑动翻页、Esc 或点击空白处关闭
- **文档（含 Markdown 作文）**：纪元详情页默认展示 `Documents` 文件夹下的文档（数量可配置），支持
  `.md`（在线阅读+下载）以及 docx/pdf/xlsx/pptx/txt/zip 等常见格式（仅下载）；有"一键打包下载"按钮，
  把这个纪元的全部文档实时打成一个 zip 流式下载，不用一个个点
- **视频**：纪元详情页默认展示 `Videos` 文件夹下的视频（数量可配置），同样有"查看全部"；如果某个
  视频文件和某个 `.md` 文件同名（比如 `运动会.mp4` + `运动会.md`），播放页会自动把这篇 `.md` 渲染在
  播放器下方，当作这段视频的"说明文字"；缩略图优先用同名的手动封面图（`运动会.jpg`/`.png`/`.webp`），
  没有的话在装了 ffmpeg 的情况下自动截帧生成
- **超大相册友好**：图片/文档/视频的"查看全部"页面用分批渲染（先渲染一部分 + "加载更多"按钮），纪元
  里有几百个文件也不会让页面一次性卡顿
- **书卷质感的 Markdown 阅读器**：在线阅读弹层（以及纪元简介、视频说明文字）用了区别于站点其它部分
  的暖色"翻开一本书"配色，楷体/衬线字体排版；阅读弹层标题下方带一条发光的红色细线。全站统一用
  [markdown-it](https://github.com/markdown-it/markdown-it) 渲染，**所有第三方库（markdown-it/
  KaTeX/Mermaid/DOMPurify）都随项目本地打包分发**（`public/vendor/`），不依赖任何外部 CDN 或公网
  访问，纯内网环境也能正常使用。支持标题、列表、表格、任务列表、代码块等标准 GFM 语法，以及：
  数学公式 `$E=mc^2$` / `$$...$$`（KaTeX）、流程图/时序图 ` ```mermaid `（Mermaid）、表情短代码
  `:smile:`、提示框 `::: tip ... :::`、脚注 `[^1]`、可折叠内容 `<details><summary>`（原始 HTML 会
  经过 DOMPurify 消毒后再显示，挡掉 `<script>`/事件属性等注入手法，只放行结构性标签）
- **Markdown 编辑器**（可选功能，`.env` 设置 `MDEDIT_PASSWORD` 后开启）：`/mdedit.html` 是一个左中右
  三栏的在线 Markdown 编辑器——左边浏览/新建/重命名/删除 `SOURCE_DIR` 下任意文件夹里的 `.md` 文件
  （可以收起腾地方），中间写原始 Markdown（工具栏一键插入常用语法，含提示框/折叠内容/脚注/表情），
  右边实时预览，效果和阅读弹层完全一致；顶部可以切换"仅编辑 / 左右分栏 / 仅预览"三种视图模式，
  左右分栏时中间分割线可以拖动调整宽度比例，编辑器自己还有独立的浅色/深色主题切换（和站点整体配色
  是两回事）；右上角"📖 教程"按钮打开一份示例文档，演示所有支持的语法。这是一个能写文件的功能，用的
  是和站点整体密码完全独立的另一套密码/会话（如果站点本身也设了 `ACCESS_PASSWORD`，相当于要连过
  两关）
- **两套配色主题**：默认冷色调深色主题，也可以在 `.env` 里切换成更贴近"家庭相册"感觉的暖色调主题
  （`THEME=warm`）；主题由服务端直接写进页面 HTML 返回，不会有"先按深色渲染完再切换成暖色"的闪烁
- **交互细节**：图片/文档/视频三个栏目标题鼠标悬浮时会变色、字号变大；纪元节点、卡片都有悬浮反馈；
  各页面有淡入动画和骨架屏加载态，比纯文字"正在加载..."更平滑
- **响应式设计**：PC 宽屏（1200px 居中留白）与手机窄屏（留白收窄、字号自适应）均做了适配，允许用户
  正常双指缩放（未禁用浏览器缩放）
- **短 TTL 缓存**：每个纪元的扫描结果有短缓存（时长可配置），减少来回浏览时的重复磁盘扫描；缓存条目
  数也有上限，长期运行不会无限增长
- **路径穿越防护**：所有对外暴露的文件/纪元 ID 都是"相对源目录路径"的 base64url 编码，访问时会重新
  校验解析出的真实路径确实落在 `SOURCE_DIR` 内部，并且扩展名在各自白名单内
- **可选的简单密码保护**：`.env` 里设置 `ACCESS_PASSWORD` 后，全站会先跳到一个只有一个密码框的自定义
  登录页（`/login.html`），登录成功后写一个 HttpOnly Cookie 会话，作为"只在私网部署"之外的最低限度
  安全网；顶部导航栏会出现"退出登录"链接

## 技术栈

- 后端：Node.js + Express 5 + archiver（一键打包下载用）
- 前端：原生 HTML/CSS/JavaScript，无构建工具，无框架依赖
- Markdown 渲染：[markdown-it](https://github.com/markdown-it/markdown-it)（本地打包分发，全站统一）
- 数学公式：KaTeX；流程图：[Mermaid](https://mermaid.js.org/)；HTML 消毒：[DOMPurify](https://github.com/cure53/DOMPurify)
  （以上都随项目本地打包分发，见 `public/vendor/`，不依赖任何外部 CDN）
- 视频缩略图：ffmpeg（可选，软依赖；也可以完全不装，用手动封面图代替）

## 安装步骤

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

```bash
cp .env.example .env
```

打开 `.env`，至少需要修改这一项：

```bash
SOURCE_DIR=/真实存在的源目录绝对路径
```

其它字段都有合理默认值，不改也能正常运行。`.env` 完整字段说明：

| 分组 | 字段 | 默认值 | 说明 |
|---|---|---|---|
| 服务器 | `PORT` | `3000` | 服务监听端口 |
| | `NODE_ENV` | `development` | `development` 或 `production` |
| 站点信息 | `SITE_NAME` / `SITE_NAME_EN` | 拾光编年史 / EraLog | 站点中/英文名称 |
| | `COPYRIGHT_YEAR` | 留空=当前年份 | 页脚版权年份，留空自动取服务启动时的年份 |
| | `THEME` | `dark` | `dark`（冷色调）或 `warm`（暖色调） |
| 安全 | `ACCESS_PASSWORD` | 留空=不启用 | 设置后要求先在自定义登录页输入密码（Cookie 会话） |
| | `LOGIN_TITLE` | 请输入访问密码 | 登录页标题文字 |
| | `SESSION_EXPIRE_DAYS` | `30` | 登录会话有效期（天），`0`=关闭浏览器即失效 |
| Markdown 编辑器 | `MDEDIT_PASSWORD` | 留空=功能关闭 | 设置后开放 `/mdedit.html`，用独立的一套密码/会话 |
| | `MDEDIT_LOGIN_TITLE` | 编辑器访问密码 | 编辑器登录页标题文字 |
| 数据源 | `SOURCE_DIR` | 无，必填 | 源目录绝对路径 |
| | `DIR_PICTURES` / `DIR_DOCUMENTS` / `DIR_VIDEOS` | Pictures / Documents / Videos | 纪元内固定子目录名，可改成中文等 |
| | `ABOUT_FILENAME` | `about.md` | 纪元简介文件名 |
| | `PROFILE_FILENAME` | `profile.md` | 首页人物简介文件名（放在 `SOURCE_DIR` 根目录） |
| 展示数量 | `HOME_IMAGE_LIMIT` / `HOME_VIDEO_LIMIT` / `HOME_DOC_LIMIT` | 8 / 4 / 10 | 纪元详情页首屏各栏目展示数量 |
| 缓存 | `ERA_CACHE_TTL_SECONDS` | `15` | 纪元内容扫描缓存时长，`0`=禁用 |
| | `ERA_CACHE_MAX_ENTRIES` | `200` | 缓存最多保留的纪元数，超过淘汰最旧的 |
| | `VIDEO_CACHE_DAYS` / `THUMB_CACHE_DAYS` | 7 / 1 | 浏览器缓存视频/缩略图的天数 |
| Markdown 渲染 | `MAX_MD_READ_MB` | `2` | 在线阅读 `.md` 文件的大小上限 |
| 视频缩略图 | `THUMB_SEEK_SECONDS` | `3` | ffmpeg 截帧位置（秒） |
| | `THUMB_WIDTH` | `320` | 缩略图宽度（px） |
| 排序 | `SORT_BY` | `name` | `name`（文件名）或 `mtime`（修改时间） |
| 搜索 | `SEARCH_LIMIT` | `30` | 搜索接口单次最多返回结果条数（超过的只计数，不下发详情） |

### 3. 整理你的文件

在 `SOURCE_DIR` 下面按"一个文件夹一个纪元"的方式整理，建议用数字前缀方便排序和识别。**每个纪元目录
下面必须有这样固定的结构**（文件夹名不区分大小写，但拼写要一致；具体名字可以用上面的 `DIR_PICTURES`
等字段自定义）：

```
SOURCE_DIR/
├── profile.md                # （可选）首页人物简介文字
├── avatar.png                 # （可选）首页头像，找不到就用内置占位图；也支持 .jpg/.jpeg/.webp
├── eras.json                  # （可选）集中配置所有纪元的名称/图标，见下文
├── 01_kindergarten/          # 幼儿园纪元
│   ├── era.json               # （可选）只覆盖这一个纪元的名称/图标，优先级高于 eras.json
│   ├── about.md                # 这个纪元的简介，会直接显示在纪元详情页顶部
│   ├── Pictures/                # 图片，jpg/png/gif/webp/bmp，支持任意深度子文件夹
│   ├── Documents/               # 文档：.md（作文，可在线阅读）+ docx/pdf/xlsx 等（仅下载）
│   └── Videos/                  # 视频（可选），mp4 等；同名 .md 是说明文字，同名图片是手动封面
├── 02_elementary/            # 小学纪元（结构同上）
├── 03_middle_school/         # 初中纪元
├── 04_high_school/           # 高中纪元
└── 05_university/            # 大学纪元
```

`Pictures` / `Documents` / `Videos` 内部允许有任意深度的子文件夹（比如按日期分子文件夹），程序会递归
扫描；`about.md`、`era.json`、`Videos` 文件夹本身都是可选的，缺了就对应部分不显示、不报错。纪元的
顺序按目录名开头的数字排序，没有数字前缀的话按名称排在最后。

**`eras.json`**（放在 `SOURCE_DIR` 根目录，集中配置）：

```json
{
  "01_kindergarten": { "label": "幼儿园纪元", "icon": "🧸" },
  "02_elementary": { "label": "小学时光", "icon": "🎒" }
}
```

**`era.json`**（放在某个纪元目录下面，只覆盖这一个纪元，优先级比 `eras.json` 更高）：

```json
{ "label": "幼儿园纪元", "icon": "🧸" }
```

两份配置都不存在时，会退回内置的关键词识别（结果同样是"XX纪元"这种命名），再不行就直接用去掉数字
前缀的原目录名兜底，不会报错。

### 4. 放置头像和首页介绍文字

- 头像：把孩子的照片命名为 `avatar.png`（或 `.jpg`/`.jpeg`/`.webp`），放进 `SOURCE_DIR/avatar.png`；
  不放的话会显示项目自带的占位图
- 介绍文字：在 `SOURCE_DIR/profile.md` 里用 Markdown 写一段介绍，会直接渲染在首页头像旁边；不放的话
  这部分文字不会显示（如果同时也没有任何纪元，整个头像区域都会隐藏，不会出现只有头像没有内容的空白）

### 5. 启动服务

```bash
npm start
```

看到下面的输出说明启动成功：

```
拾光编年史 (EraLog) 服务已启动: http://localhost:3000
源目录: /your/source/dir
运行模式: development
```

浏览器打开 `http://localhost:3000` 即可浏览。

### 6.（可选）放置 Logo 和网站图标

- Logo：`public/images/logo.png`（建议高度 48-96px、透明背景 PNG）
- 网站图标：`public/favicon.ico`

不存在也不会报错，页面会自动隐藏 logo 位置、浏览器标签显示默认图标。

## Markdown 编辑器

`/mdedit.html` 是一个可选的在线 Markdown 编辑功能，默认关闭。启用方法：

```bash
MDEDIT_PASSWORD=你自己定的一个密码
```

设置好重启服务后，访问 `http://localhost:3000/mdedit.html`（或者点站点里的"📝 编辑器"链接）
就会先跳到一个独立的登录页要求输入这个密码——和站点整体的 `ACCESS_PASSWORD` 是两套完全独立的
密码/会话，如果两个都设置了，相当于要连过两关。没设置 `MDEDIT_PASSWORD` 的话，`/mdedit.html`
和相关接口一律返回 404，就像这个功能不存在一样。

### 界面说明

三栏布局：

- **左栏 · 文档列表**：面包屑导航 + 当前文件夹下的子文件夹/`.md` 文件列表。点文件夹进去，点文件名
  打开编辑；每个文件右侧有重命名 / 删除按钮；顶部"＋ 新建文档"、"＋ 新建文件夹"在当前浏览的文件夹
  下创建；标题栏的"«"按钮可以收起整个侧栏给编辑区腾地方，收起后左边缘会留一个"»"小按钮随时展开
- **中栏 · 原始 Markdown**：纯文本编辑区，顶部工具栏可以快速插入常用语法（选中一段文字再点按钮会
  把这段文字包起来），支持 `Ctrl/Cmd + S` 保存
- **右栏 · 实时预览**：和站点其它地方（阅读弹层、纪元简介）用的是同一套 markdown-it 渲染逻辑，
  效果完全一致

右上角"📖 教程"按钮会加载一份内置的示例文档（不对应真实文件，随便改随便玩），演示所有支持的语法。

编辑区/预览区上方有一排视图控制：

- **仅编辑 / 左右分栏 / 仅预览**：三种视图模式，会记住上次的选择；左右分栏模式下中间有一条可以
  左右拖动的分割线，调整编辑区/预览区的宽度比例（也会记住）
- **🌙/☀️ 主题切换**：编辑器自己的浅色/深色配色，和 `.env` 里 `THEME` 控制的站点整体配色是两回事，
  只影响这个编辑页面本身，方便有人喜欢深色写字、有人喜欢浅色

### 支持的 Markdown 语法

除了标题、粗斜体、删除线、列表、表格、代码块、引用、链接、图片这些标准 GFM 语法之外，还支持：

| 语法 | 写法 | 说明 |
|---|---|---|
| 数学公式 | `$E=mc^2$` / `$$...$$` | KaTeX 渲染 |
| 流程图/时序图 | ` ```mermaid ` 代码块 | Mermaid 渲染，支持 `graph`/`sequenceDiagram` 等各种图表类型 |
| 任务列表 | `- [ ] 待办` / `- [x] 已完成` | 渲染成禁用态 checkbox |
| 表情 | `:smile:` `:heart:` `:tada:` 等 | GitHub 风格短代码，收录约 150 个常用表情 |
| 提示框 | `::: tip 标题\n内容\n:::` | 还支持 `warning` / `danger` / `note` / `info` 类型，内容支持嵌套 Markdown |
| 脚注 | `文字[^1]` + `[^1]: 脚注内容` | 按引用出现顺序编号，点击角标或 ↩ 可以来回跳转 |
| 折叠内容 | `<details><summary>标题</summary>内容</details>` | 原始 HTML，渲染结果会经过 DOMPurify 消毒 |

工具栏上对应这些语法都有一键插入按钮。

### 保存位置

新建文档默认保存到"当前左栏浏览到的那个文件夹"，可以是 `SOURCE_DIR` 下面任意深度的任意文件夹——
不只是某个纪元的 `Documents` 目录，也可以是 `Pictures`、`Videos`，或者你自己新建的文件夹。这个
编辑器本身不区分"这是纪元简介"还是"这是作文"，你保存在哪、文件名叫什么，站点其它地方（纪元详情页、
文档栏目）就按已有的规则（`about.md`、`Documents/` 目录等）自动识别展示。

### 安全边界

- 读写接口只认 `.md` 扩展名，不能通过这套接口碰到图片、视频或任何其它类型的文件
- 所有路径都会校验确实落在 `SOURCE_DIR` 内部，拒绝 `../` 等穿越尝试
- 新建文件夹的名字不能包含路径分隔符，不能是 `.`/`..`
- 和站点密码保护一样，登录接口有失败次数限流（15 分钟内错 10 次锁定 15 分钟）
- 支持 `<details>` 这类原始 HTML 意味着渲染时开启了 markdown-it 的 `html` 选项，为了不让这个能力
  变成 XSS 入口，渲染结果统一经过 DOMPurify 消毒——`<script>`、`onclick` 等事件属性、`javascript:`
  链接都会被过滤掉，只放行 `<details>`/`<summary>` 之类的结构性标签

## 目录结构

```
EraLog/
├── .env.example
├── data/thumbnails/           # 视频缩略图缓存
├── src/
│   ├── server.js              # 主入口：路由、安全响应头、HTML 主题/标题注入（防 FOUC）
│   ├── auth.js                 # 密码保护的通用作用域工厂 + 站点整体的 ACCESS_PASSWORD 实例
│   ├── editorAuth.js            # Markdown 编辑器的独立密码作用域（基于 auth.js 的工厂创建）
│   ├── config.js              # 环境变量读取、类型转换与默认值、启动前校验
│   ├── scanner.js             # 纪元识别（含 eras.json/era.json 覆盖）、固定结构扫描、
│   │                             通用路径校验（编辑器用）、LRU 缓存、全站搜索、防路径穿越
│   ├── eraApi.js               # 纪元列表 / 纪元详情 / 全量列表 / 简介 / 搜索 / 在线阅读 / 打包下载
│   ├── mdEditorApi.js          # 编辑器文件管理接口：目录树 / 读写 / 删除 / 重命名 / 新建文件夹
│   ├── imageView.js            # 图片内嵌查看
│   ├── attachmentDownload.js   # 文档下载（含 .md）
│   ├── videoStream.js          # HTTP Range 流式传输视频
│   └── thumbnail.js            # 视频缩略图：手动封面优先，其次 ffmpeg 自动截帧
├── public/
│   ├── index.html              # 首页：人物简介 + 统计 + 搜索 + 纪元时间轴
│   ├── browse.html             # 纪元详情：简介 + 图片/文档/视频（各自"查看全部"）
│   ├── images.html / attachments.html / videos.html   # 某个纪元下的全量列表（分批渲染）
│   ├── player.html             # 播放页（含可折叠说明文字块）
│   ├── login.html              # 站点密码登录页（仅 ACCESS_PASSWORD 启用时会用到）
│   ├── mdedit.html             # Markdown 编辑器（仅 MDEDIT_PASSWORD 启用时会用到）
│   ├── mdedit-login.html       # 编辑器专属的密码登录页
│   ├── mdedit-tutorial.md      # 编辑器"📖 教程"按钮加载的示例文档
│   ├── images/avatar.png       # 内置头像占位图（放了 SOURCE_DIR/avatar.png 就不会用到这张）
│   ├── vendor/                  # 本地打包的第三方库（markdown-it/KaTeX/Mermaid/DOMPurify），
│   │                              见 public/vendor/README.md
│   └── js/
│       ├── timeline.js / browse.js / images.js / attachments.js / videos.js / player.js
│       ├── login.js / mdeditLogin.js / mdedit.js
│       ├── markdownRender.js    # 统一的 Markdown 渲染层：markdown-it + 任务列表/Mermaid/表格/
│       │                          提示框/脚注/表情/DOMPurify 消毒等扩展，全站唯一的渲染入口
│       ├── mdReader.js          # 书卷质感阅读弹层 + 文档列表渲染（共用）
│       ├── assetLoader.js       # 本地加载工具：给 vendor/ 下的第三方库文件插入 script/link 标签
│       ├── katexLoader.js       # KaTeX 按需加载 + 公式渲染（markdownRender.js 依赖）
│       └── common.js / siteConfig.js / lightbox.js
└── scripts/optimizeVideo.js    # 可选：视频快速启动优化工具，用法见下文
```

## 视频加载速度优化

如果视频播放启动比较慢，常见原因是 MP4 索引信息（moov atom）在文件末尾。可以用自带工具做无损修复：

```bash
npm run optimize-video -- 你的视频.mp4
```

会在同目录生成 `你的视频.faststart.mp4`，确认没问题后自行替换原文件。需要 ffmpeg。

## 安全设计

| 风险点 | 防护方式 |
|---|---|
| 路径穿越 | 每一个文件/纪元的真实路径都会校验确实落在 `SOURCE_DIR` 内，拒绝 `../` 等穿越尝试；文件访问额外校验扩展名在图片/视频/文档三套独立白名单内 |
| 未授权访问 | 默认无鉴权，仅建议私网部署；`.env` 设置 `ACCESS_PASSWORD` 后启用自定义登录页 + Cookie 会话，密码比较使用定长比较避免时序攻击，同一 IP 15 分钟内登录失败 10 次会锁定 15 分钟，会话存服务端内存，重启服务后全部失效 |
| 写权限滥用 | Markdown 编辑器（`/mdedit.html`）默认关闭，需要显式设置 `MDEDIT_PASSWORD` 才会开放，用的是和站点密码完全独立的另一套会话；读写接口只认 `.md` 扩展名，且同样有登录失败限流 |
| 跨站点滥用 | `X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy: same-origin`，以及只允许同源脚本/样式/字体的 `Content-Security-Policy`（markdown-it/KaTeX/Mermaid/DOMPurify 都是本地文件，不需要放行任何外部域名） |
| 原始 HTML 注入 | Markdown 里的 `<details>` 等原始 HTML 标签会被渲染（`html: true`），但渲染结果统一经过 DOMPurify 消毒，`<script>`、`on*` 事件属性、`javascript:` 链接等注入手法会被过滤掉，只放行结构性标签 |

**注意**：`ACCESS_PASSWORD` / `MDEDIT_PASSWORD` 都只是最低限度的门槛（单一密码，没有用户名区分/多用户
管理），不能替代网络层隔离。请优先只在私人内网使用；如需公网访问，仍然建议在前面加一层更完善的反向
代理鉴权，Markdown 编辑器这种写权限功能尤其不建议直接暴露在公网。

## 常见问题

**Q: 首页时间轴是空的？**
A: 检查 `.env` 里的 `SOURCE_DIR` 是否指向了正确的绝对路径，以及该目录下是否存在一级子目录（以 `.`
开头的隐藏目录会被跳过，不算作纪元）。

**Q: 某个纪元下明明放了图片/文档/视频，但页面上没有显示？**
A: 检查文件夹名字是否严格是 `Pictures` / `Documents` / `Videos`（大小写不敏感，但拼写要对，或者用
`.env` 里的 `DIR_PICTURES` 等字段确认改成了什么名字），并且这几个文件夹要直接放在纪元目录下面一级，
不能再套一层。另外扫描结果有短缓存（`ERA_CACHE_TTL_SECONDS`），刚放进去的文件要等这么久才会出现。

**Q: 纪元名字显示得不好看，比如直接显示了目录原名？**
A: 内置只识别了 kindergarten/elementary/middle/high/university 这几个关键词（及对应中文）。更推荐
的做法是用 `eras.json` 或某个纪元目录下的 `era.json` 显式指定 `label`/`icon`，不需要改代码。

**Q: 视频没有显示"说明文字"？**
A: 说明文字来自"和视频同名的 `.md` 文件"（放在 `Videos` 文件夹里同一层，比如 `运动会.mp4` +
`运动会.md`），文件名（不含扩展名）必须完全一致，且区分大小写。

**Q: 视频缩略图不好看/没装 ffmpeg？**
A: 放一张和视频同名的 `.jpg`/`.png`/`.webp` 图片在同一个文件夹（比如 `运动会.mp4` + `运动会.jpg`），
会优先使用这张图当封面，完全不需要 ffmpeg。

**Q: Markdown 阅读器里的数学公式没有渲染成正常的数学符号？**
A: 公式渲染依赖 KaTeX，是本地文件（`public/vendor/katex/`），第一次打开阅读弹层时按需加载，不需要
公网访问。如果确实没有渲染，检查一下 `public/vendor/` 目录是不是被误删了，浏览器开发者工具的
控制台（Console）会打印具体的加载失败原因。

**Q: "一键打包下载"按钮点了没反应/提示没有可打包的文档？**
A: 这个纪元的 `Documents` 文件夹下（含子文件夹）确实没有符合白名单扩展名的文件。

**Q: 忘记 `ACCESS_PASSWORD` 密码了怎么办？**
A: 改 `.env` 里的 `ACCESS_PASSWORD`（或清空来临时关闭密码保护），重启服务即可，没有找回机制。
`MDEDIT_PASSWORD` 忘记了同理。

**Q: 访问 `/mdedit.html` 一直提示 404？**
A: 检查 `.env` 里有没有设置 `MDEDIT_PASSWORD`——这个功能默认关闭，不设置密码的话页面和接口都会
返回 404，不是出了故障。

**Q: 编辑器保存文档提示"目标文件夹不存在"？**
A: 保存只会存进"已经存在的文件夹"，不会因为一次保存就隐式创建一整串新目录。先用左栏的
"＋ 新建文件夹"建好目标文件夹，再保存。

**Q: 编辑器预览里的流程图/数学公式没有渲染出来，还是原始的 ` ```mermaid ` / `$...$` 文本？**
A: Mermaid、KaTeX、markdown-it 都是本地文件（`public/vendor/`），不依赖公网访问；如果没有渲染，
八成是这个目录被误删或者没跟着一起部署，打开浏览器开发者工具的控制台能看到具体的加载失败信息。

## License

仅供个人/家庭私人使用。
