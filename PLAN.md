# llm_wiki_cloud — 实施计划

> 目标：在不依赖任何本地工程/服务的前提下，通过浏览器访问一个静态站点即可获得 `llm_wiki` 的全部核心能力。
>
> 决策：**纯浏览器 + File System Access API + IndexedDB + transformers.js + Chromium-only**。
> Obsidian 兼容性通过 FSA 直接读写用户本地 vault 文件夹来满足。
> Web Clipper 通过 Chrome Extension 的 `externally_connectable` 直连 Web App。

---

## 1. 总体架构

```
┌──────────────────────── Browser (Chromium) ────────────────────────┐
│  React 19 + Vite (静态站，可托管在 GitHub Pages / file://)         │
│                                                                      │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  Adapter Layer  (替换 Tauri invoke / plugin-* / fetch)        │   │
│  │  - fsAdapter   : FileSystemDirectoryHandle (FSA)              │   │
│  │  - storeAdapter: IndexedDB (Dexie)                            │   │
│  │  - httpAdapter : 原生 fetch (LLM/Tavily 直连，依赖 CORS)      │   │
│  │  - parseAdapter: WASM/JS 解析器                               │   │
│  │  - vectorAdapter: transformers.js + IndexedDB 余弦检索         │   │
│  │  - clipAdapter : chrome.runtime / BroadcastChannel            │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                      │
│  复用 llm_wiki/src/* 的 95% 业务代码 (lib/, components/, stores/)   │
└─────────────────────────────────────────────────────────────────────┘

Chrome Extension (V3, externally_connectable) ←→ Web App
```

## 2. 目录结构

```
llm_wiki_cloud/
├── package.json                # 移除 @tauri-apps/* 与 src-tauri/
├── vite.config.ts
├── index.html
├── src/
│   ├── adapters/
│   │   ├── fs/                 # FSA 实现 + handle 缓存
│   │   ├── store/              # Dexie IndexedDB
│   │   ├── http/               # fetch + 可选自定义代理
│   │   ├── parse/              # pdf/docx/xlsx/pptx
│   │   ├── vector/             # transformers.js + IDB
│   │   └── clip/               # extension bridge
│   ├── commands/fs.ts          # 等价 Tauri invoke 接口，内部调 adapter
│   ├── lib/                    # 自 llm_wiki/src/lib 复制；少量改动
│   ├── components/             # 完整复用
│   ├── stores/                 # zustand
│   ├── workers/                # parser/embedder/search worker
│   ├── i18n/, types/, assets/
│   └── browser-compat/         # FSA 探测引导
├── extension/                  # Chrome MV3 Web Clipper
└── README*.md
```

## 3. 子系统映射

| 桌面端 | 云版 |
|---|---|
| Rust `read_file/write_file/list_directory` | `FileSystemDirectoryHandle.*` |
| `tauri-plugin-store` | Dexie/IndexedDB |
| `tauri-plugin-http`（绕 CORS） | `fetch` + 用户可选代理 URL |
| `pdf-extract / pdfium` | `pdfjs-dist` |
| `docx-rs` | `mammoth` + turndown |
| `calamine`（xlsx/xls/ods） | SheetJS `xlsx` |
| Rust pptx 解析 | `jszip` + `DOMParser` |
| `lancedb` | transformers.js + IDB + 余弦（worker）|
| `tiny_http` clip server | `externally_connectable` + chrome.runtime |
| Claude CLI subprocess | 删除（浏览器无子进程）|
| macOS hide / 关闭确认 | 删除 / `beforeunload` |
| Tauri Updater | 拉 GitHub Release JSON |

## 4. 实施分期

| 阶段 | 目标 |
|---|---|
| P0 | Vite/React 脚手架，剥离 Tauri，浏览器兼容性自检 |
| P1 | FSA + IDB；`commands/fs.ts`、`persist.ts` 走 adapter |
| P2 | LLM/HTTP 适配；`tauri-fetch.ts`→`http.ts`；移除 claude-cli |
| P3 | 文档解析 worker（pdf/docx/xlsx/pptx）|
| P4 | UI/ingest/search/graph/chat/review/lint 全联调 |
| P5 | transformers.js 嵌入 + IDB 余弦检索 |
| P6 | Chrome Extension Web Clipper |
| P7 | i18n、文档、`gh-pages` 部署工作流 |
| P8 | 单元测试在 jsdom 下通过 |

## 5. 验收标准

1. 全程仅访问 URL → 选择文件夹 → 配置 LLM Key → 完成首次 ingest → 看到知识图谱与对话。
2. 同一文件夹用 Obsidian 打开能正常浏览（[[wikilink]]、frontmatter 不变）。
3. 关键 vitest 单元测试在 jsdom + FSA mock 下通过。
4. Lighthouse PWA 评分 ≥ 90；首屏 < 3s。
5. Chrome Extension 剪藏在 1s 内出现于 Web App 的 ingest 队列。

## 5b. 完成情况快照

- ✅ P0–P8 全部落地，`npx vitest run` **870/870** 通过。
- ✅ `npx vite build` 成功；主 shell 324KB（gzip 98KB），按 vendor 拆分（pdfjs / milkdown / sigma / mammoth / xlsx / transformers / onnxruntime / react / ui / clipper）。
- ✅ Service Worker 资源桥（`/public/asset-sw.js` + `src/adapters/fs/asset-bridge.ts`）：`<img>` / `<video>` 同步 src 通过 `/__llmwiki-asset__/<path>` 经 SW postMessage 回到主线程，由 FSA 读字节响应。
- ✅ Transient 文件桶在 `readFile/readFileBytes/writeFile/writeFileBytes/fileExists/deleteFile` 中正确路由到 IDB 而非 FSA。
- ✅ Settings → About 新增 "Cloud Edition" 卡片：扩展 ID 注册 + 当前文件夹重新授权按钮。
- ⏳ 端到端验收（真机 Chrome + Lighthouse）需用户在本地浏览器中执行；headless 容器无 Chromium。
- ⏳ Web Worker 化（embedder/parser/search）—— 当前在主线程动态 import；首次 30MB 模型加载会阻塞 UI，建议后续迁移到 worker。

## 6. 风险

- Safari/Firefox 不支持 FSA → 启动给出引导，OPFS 应急模式留作 v2。
- 部分 LLM 不允 CORS → UI 提供"自定义代理 URL"。
- transformers.js 首次 ~30MB → SW 缓存 + 进度提示 + 可禁用。
- API Key 暴露于浏览器 → 与桌面版风险等价；提示用户。
