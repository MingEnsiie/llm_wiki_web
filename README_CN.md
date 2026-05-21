# LLM Wiki Cloud

> **纯浏览器版**的 [LLM Wiki](../llm_wiki)。
> 零安装、零本地服务 — 打开网址，选择本地文件夹，填入 LLM API Key，即可使用。

<p align="center">
  <strong>会自我构建的个人知识库 — 现在跑在浏览器里。</strong>
</p>

<p align="center">
  <a href="README.md">English</a> | 中文
</p>

---

## 与桌面版的差异

| 维度 | llm_wiki（桌面）| llm_wiki_cloud（本项目）|
|---|---|---|
| 运行时 | Tauri + Rust + 原生 webview | 纯浏览器（Chromium 86+）|
| 安装 | DMG / MSI / DEB / AppImage | 打开 URL |
| 文件系统 | Rust `std::fs` | **File System Access API** |
| 设置/对话持久化 | tauri-plugin-store（JSON）| **IndexedDB（Dexie）**|
| 文档解析 | pdf-extract / docx-rs / calamine | **pdfjs-dist / mammoth / SheetJS / JSZip** |
| 向量检索 | LanceDB（Rust）| **transformers.js + IndexedDB 余弦** |
| LLM HTTP | tauri-plugin-http（绕开 CORS）| 原生 `fetch` + 可选用户代理 |
| Web Clipper | 本地 HTTP `:19827` | **Chrome Extension `externally_connectable`** |
| Obsidian 兼容 | 是（直接写盘）| **是**（FSA 写入真实文件夹）|

其余所有功能 — React UI、知识图谱、Louvain 社区、图谱洞察、两步 CoT
ingest、多会话聊天、KaTeX 渲染、Review 队列、Deep Research — **共用同一份业务代码**，通过 Vite path alias 把每个
`@tauri-apps/*` 重定向到浏览器 shim。

## 浏览器支持

| 浏览器 | 状态 |
|---|---|
| Chrome / Edge / Brave / Arc / 任意 Chromium ≥ 86 | ✅ |
| Firefox / Safari | ❌（无 File System Access API）|

启动时会自动探测，不支持的浏览器会显示引导提示。

## 快速开始

```bash
git clone https://github.com/MingEnsiie/llm_wiki_web.git llm_wiki_cloud
cd llm_wiki_cloud
npm install
npm run dev      # Vite dev server: http://localhost:1420
```

浏览器中：

1. 点击 **新建项目** → 选择（或新建）一个空文件夹，浏览器会请求一次读写权限。
2. **Settings** → 填入 LLM 提供商 API Key + 模型名。
   * OpenAI、Anthropic、Google Gemini、Ollama 及任意 OpenAI 兼容端点均可。
   * 若提供商不支持浏览器 CORS，可填写可选的 **Proxy URL**。
3. **Sources** → 导入文档（PDF / DOCX / MD / XLSX / PPTX / TXT …）。
4. 在 **Activity Panel** 中观察 LLM 实时构建 wiki。
5. 像桌面版一样使用 **Chat**、浏览 **知识图谱**、处理 **Review**、跑 **Lint**、触发 **Deep Research**。

## 部署为静态站点

仓库已内置 GitHub Pages 工作流：`.github/workflows/deploy.yml`。每次推送到
`main` 都会执行 typecheck、测试和构建，然后发布 `dist/`。

```bash
npm run build              # 生成 dist/
# 然后把 dist/ 部署到 GitHub Pages / Netlify / S3 / file:// 任意位置
```

建议设置如下响应头以启用 `SharedArrayBuffer`（部分 transformers.js / pdfjs 路径会受益）：

```
Cross-Origin-Opener-Policy:    same-origin
Cross-Origin-Embedder-Policy:  require-corp
```

dev server 已默认设置上述头部。

## 向量检索（可选）

在 **Settings → Embedding** 选择以下任一方案：

1. **本地（推荐用于中小规模 wiki）** — Endpoint 填 `local://transformers`，模型选
   `Xenova/all-MiniLM-L6-v2` 之类。模型约 25MB，首次下载，浏览器自动缓存，**全程在端上推理**。
2. **远端 OpenAI 兼容 API** — 任意 `/v1/embeddings` 端点。
3. **关闭** — 退化为分词 + 图谱相关性检索（与桌面版同样可选）。

向量存储于 IndexedDB；余弦相似度在主线程（大规模时 Web Worker）执行。

## Web Clipper 扩展

```
1. 打开 chrome://extensions
2. 启用 "开发者模式"
3. "加载已解压的扩展" → 选择 extension/ 目录
4. 打开一次 LLM Wiki Cloud Web App，扩展会自动登记
5. 浏览任意网页 → 点击工具栏图标 → "Clip"
```

剪藏内容通过 `chrome.runtime.sendMessage` 直送已打开的 Web App tab，**无需任何本地服务**。如果 Web App 没打开，剪藏会暂存在 `chrome.storage.local`，下次访问 Web App 时自动投递。

## 架构

```
Browser (Chromium 86+)
  ├─ React 19 / Vite / Tailwind
  ├─ adapter 层
  │   ├─ FSA          : FileSystemDirectoryHandle（每个项目一个）
  │   ├─ IDB store    : Dexie (chats / reviews / queue / embeddings / kv)
  │   ├─ HTTP fetch   : 原生 fetch + 可选代理
  │   ├─ parse        : pdfjs / mammoth / SheetJS / jszip
  │   ├─ vector       : transformers.js + IDB 余弦
  │   └─ clip         : chrome.runtime onMessageExternal
  └─ 复用 llm_wiki/src/lib 全部业务代码（95%）

Chrome Extension (MV3)
  └─ Readability + Turndown → externally_connectable → Web App
```

详见 `PLAN.md`。

## 数据存储位置

你选择的文件夹中：

```
my-wiki/
├── purpose.md
├── schema.md
├── raw/
│   ├── sources/      ← 导入的文档
│   ├── assets/
│   └── web-clips/    ← Chrome Extension 投递的剪藏
├── wiki/
│   ├── index.md  log.md  overview.md
│   ├── entities/  concepts/  sources/  queries/  synthesis/  comparisons/
└── .obsidian/        ← 可直接在 Obsidian 中打开本目录
```

浏览器侧的状态（聊天历史、设置、ingest 队列、向量索引）保存在站点 origin 的 IndexedDB。如需备份请使用 **Settings → Export**。

## Phase 2 — 学习模块

云端版除了 wiki 本身，还内置了一套把原始资料转化为长期掌握度的学习流程。

- **总览页** 已成为默认首页。左侧是 *课程* 列表，右侧是项目内的全部资料，
  随所选课程过滤。
- **课程**（Courses）是凌驾于文件系统之上的轻量分组：每篇资料的
  frontmatter 中可写入一个 `course:` 数组，项目级注册表保存在
  `.llm-wiki/courses.json`（slug、显示名、颜色）。
- **标注**（Annotations）随资料保存在 `.llm-wiki/annotations/`。三种创建方式：
  - **手写墨迹**：在 PDF 上自由作画，按手势（三角 / 叉 / 套索）自动分类为
    *重要 / 错误 / 笔记*，也可用工具栏强制指定。
  - **图像识别**：丢一张教材截图，LLM 自动把下划线或圈注的区域抽成标注。
  - **PDF 导入**：一键提取 PDF 内已有的高亮与便签。
- **思维导图**：在任意概念页的 *Mindmap* 标签下，调用 LLM 生成
  [markmap](https://markmap.js.org/) 大纲并落盘缓存；点击解析得到的
  wiki 节点会跳转到对应页面。
- **卡片与掌握度**：*Flashcards* 标签会从概念页生成问答卡，使用 SM-2
  风格的简易调度算法安排复习，并在 Mastery 面板汇总最该复习的概念。
- **USER.md 自动追加**：新掌握的卡片以及处理过的错误标注会被汇总写入项目的
  `USER.md`，让 LLM 在跨会话中记住你真正学到了什么。

Phase 2 的所有功能都在浏览器中运行，无需任何服务端。重模块（markmap、
pdf.js、卡片视图等）按需分包，首屏体积维持精简。

## License

与上游项目一致：GPL-3.0，详见 `LICENSE`。
