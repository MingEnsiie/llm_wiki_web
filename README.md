# LLM Wiki Cloud

> **Browser-only** edition of [LLM Wiki](../llm_wiki).
> Zero install, zero local server — just open a URL, point it at a folder on
> your disk, plug in your LLM API key, and you're running.

<p align="center">
  <strong>A personal knowledge base that builds itself — now in your browser.</strong>
</p>

<p align="center">
  English | <a href="README_CN.md">中文</a>
</p>

---

## What's different vs. the desktop edition

| Concern | llm_wiki (desktop) | llm_wiki_cloud (this) |
|---|---|---|
| Runtime | Tauri + Rust + native webview | Pure browser (Chromium 86+) |
| Install | DMG / MSI / DEB / AppImage | Open a URL |
| File system | Rust `std::fs` | **File System Access API** |
| Settings/chat persistence | tauri-plugin-store (JSON) | **IndexedDB (Dexie)** |
| Document parsing | pdf-extract / docx-rs / calamine | **pdfjs-dist / mammoth / SheetJS / JSZip** |
| Vector search | LanceDB (Rust) | **transformers.js + IndexedDB cosine** |
| LLM HTTP | tauri-plugin-http (CORS bypass) | Native `fetch` + optional user-supplied proxy |
| Web Clipper | Local HTTP `:19827` | **Chrome Extension `externally_connectable`** |
| Obsidian compatibility | Yes (writes to disk) | **Yes** (FSA writes to a real folder) |

Everything else — the React UI, knowledge graph, Louvain communities, graph
insights, two-step CoT ingest, multi-conversation chat, KaTeX, review queue,
deep research — is **the same code**, reused via Vite path aliases that
re-route every `@tauri-apps/*` import to a browser shim.

## Browser support

| Browser | Status |
|---|---|
| Chrome / Edge / Brave / Arc / any Chromium ≥ 86 | ✅ |
| Firefox / Safari | ❌ (no File System Access API) |

A compatibility gate detects this on startup and shows an explanatory
screen on unsupported browsers.

## Quick start

```bash
git clone https://github.com/MingEnsiie/llm_wiki_web.git llm_wiki_cloud
cd llm_wiki_cloud
npm install
npm run dev      # Vite dev server on http://localhost:1420
```

Then in the browser:

1. Click **Create Project** → pick (or create) an empty folder. The
   browser will ask for read/write permission once.
2. Open **Settings** → fill in your LLM provider API key + model name.
   * OpenAI, Anthropic, Google Gemini, Ollama, and any OpenAI-compatible
     endpoint are supported.
   * For providers without browser CORS, fill the optional **Proxy URL**
     field — any tiny CORS-rewriting reverse proxy will do.
3. Open **Sources** → import documents (PDF, DOCX, MD, XLSX, PPTX, TXT…).
4. Watch the **Activity Panel** as the LLM builds your wiki.
5. Use **Chat**, browse the **Knowledge Graph**, manage **Reviews**, run
   **Lint**, kick off **Deep Research** — exactly like the desktop edition.

## Deploy as a static site

The repository includes a GitHub Pages workflow at
`.github/workflows/deploy.yml`. Every push to `main` runs typecheck, tests, and
build, then publishes `dist/` through GitHub Pages.

```bash
npm run build              # outputs dist/
# Then deploy `dist/` anywhere — GitHub Pages, Netlify, S3, file://…
```

Tip: serve with the response headers below to enable
`SharedArrayBuffer` (a few transformers.js / pdfjs hot paths benefit):

```
Cross-Origin-Opener-Policy:    same-origin
Cross-Origin-Embedder-Policy:  require-corp
```

The dev server already sets these.

## Vector search (optional)

You have three independent options — pick one in **Settings → Embedding**:

1. **Local (recommended for small wikis)** — set the endpoint to
   `local://transformers` and use a model like
   `Xenova/all-MiniLM-L6-v2`. The model (~25 MB) downloads once, is
   cached by the browser, and runs entirely on-device.
2. **Remote OpenAI-compatible API** — any `/v1/embeddings` endpoint.
3. **Disabled** — fall back to tokenized + graph relevance search
   (still very effective; the desktop edition supports the same).

Vectors are stored in IndexedDB; cosine similarity runs on the main
thread (or a Web Worker for large collections).

## Web Clipper extension

```
1. Open chrome://extensions
2. Enable "Developer mode"
3. "Load unpacked" → select the `extension/` directory
4. Open the LLM Wiki Cloud Web App once — the extension auto-registers
5. Browse to any article → click the toolbar icon → "Clip"
```

The clip is delivered to the open Web App tab via
`chrome.runtime.sendMessage` (no localhost server needed). If the Web
App isn't open, the clip is queued in `chrome.storage.local` and
delivered the next time you visit the app.

## Architecture

```
Browser (Chromium 86+)
  ├─ React 19 / Vite / Tailwind
  ├─ adapter layer
  │   ├─ FSA          : FileSystemDirectoryHandle (per project)
  │   ├─ IDB store    : Dexie (chats, reviews, queue, embeddings, kv)
  │   ├─ HTTP fetch   : native fetch + optional proxy
  │   ├─ parse        : pdfjs / mammoth / SheetJS / jszip
  │   ├─ vector       : transformers.js + cosine in IDB
  │   └─ clip         : chrome.runtime onMessageExternal
  └─ unchanged business logic from llm_wiki/src/lib (95% reuse)

Chrome Extension (MV3)
  └─ Readability + Turndown → externally_connectable → Web App
```

See `PLAN.md` for the full implementation plan.

## Project layout (what gets stored where)

Inside the folder you picked:

```
my-wiki/
├── purpose.md
├── schema.md
├── raw/
│   ├── sources/      ← imported documents
│   ├── assets/
│   └── web-clips/    ← incoming Chrome Extension clips
├── wiki/
│   ├── index.md  log.md  overview.md
│   ├── entities/  concepts/  sources/  queries/  synthesis/  comparisons/
└── .obsidian/        ← you can open this folder directly in Obsidian
```

Browser-side state — chat history, settings, ingest queue, vector index
— lives in IndexedDB under the origin you served the app from. Use
**Settings → Export** if you want to back it up.

## Phase 2 — Study features

Beyond the wiki itself, the cloud edition ships a study workflow geared at
turning your raw sources into long-term mastery.

- **Overview page** is now the default landing view. It shows a left rail of
  *courses* and, on the right, every source in the vault — filtered by the
  course you click.
- **Courses** are a lightweight grouping above the file system. A source
  belongs to zero or more courses by way of a `course:` array in its
  frontmatter, plus a project-level registry at
  `.llm-wiki/courses.json` (slug, display name, color).
- **Annotations** live next to each source under `.llm-wiki/annotations/`.
  You can create them three ways:
  - Free-hand **ink** on top of a PDF, classified into *important / wrong /
    note* by gesture (triangle / cross / lasso) or forced via the toolbar.
  - **Image vision** — drop a screenshot of a textbook page and the LLM
    extracts the underlined / circled regions as annotations.
  - **PDF import** — pull existing highlights and sticky notes out of a PDF
    in one click.
- **Mindmap** — for any concept page, the *Mindmap* tab generates a
  [markmap](https://markmap.js.org/) outline via the LLM (cached on disk).
  Clicking a node that resolves to a wiki page jumps you to it.
- **Flashcards & Mastery** — *Flashcards* tab generates Q/A cards from a
  concept page, schedules reviews with a small SM-2-ish algorithm, and
  surfaces the most-due concepts in a Mastery panel.
- **USER.md auto-append** — newly mastered cards and dismissed wrong
  annotations get summarized into your project's `USER.md` so the LLM
  remembers what you've actually learned across sessions.

All Phase 2 features run fully in the browser — no server, no extra
backend. Heavy modules (markmap, pdf.js, the flashcard view) are
code-split so the first paint stays small.

## License

GPL-3.0, same as the upstream project. See `LICENSE`.

## Credits

Methodology: [Andrej Karpathy's llm-wiki.md](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f).
Desktop implementation and most of the business logic that this cloud
edition reuses verbatim: [nashsu/llm_wiki](https://github.com/nashsu/llm_wiki).
