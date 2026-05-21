# llm_wiki_cloud — Phase 2: Course-Centric Knowledge Hub

> Locked features: **Knowledge base (wiki) · Handwritten annotation · Flashcard training**
> Decision summary
> - Course = tag inside one vault (frontmatter `course: <slug>`); registry in `.llm-wiki/courses.json`
> - Annotation inputs: **PDF ink layer + image upload + imported PDF annotations**, unified schema
> - Gesture recognition: **geometric heuristics in JS** (triangle = important, X = wrong)
> - Mindmap: **markmap-lib + markmap-view** (NotebookLM aesthetic, ~70KB gz)
> - Flashcards: **on-demand from concept page**; data at `.llm-wiki/flashcards/<slug>.json`
> - Mastery: **simple ratio + recency** in `MASTERY.md`
> - Wrongbook: structural collection now, full UI in v3
> - USER.md: **auto-append + user-editable**, headings `## Confusions / ## Preferences / ## Goals`
> - Overview page replaces current welcome screen (welcome routes there when a vault is open)

---

## 1. Vault layout additions

```
<vault>/
├── .llm-wiki/
│   ├── courses.json                 # NEW: [{slug,name,color,description?,createdAt}]
│   ├── annotations/
│   │   └── <sourceHash>.jsonl       # NEW: append-only Annotation log
│   ├── flashcards/
│   │   └── <conceptSlug>.json       # NEW
│   ├── mindmaps/
│   │   └── <conceptSlug>.md         # NEW: cached LLM outlines
│   └── wrongbook/
│       └── inbox.jsonl              # NEW (collection only in MVP)
├── wiki/
│   ├── concepts/...                 # existing
│   ├── USER.md                      # NEW
│   └── MASTERY.md                   # NEW (regenerated, fenced region)
└── raw/                             # existing; sources gain `course:` frontmatter
```

All new files are plain Markdown / JSON / JSONL → Obsidian-compatible.

## 2. Shared types (`src/types/study.ts` — created in Wave 0)

```ts
export interface Course {
  slug: string
  name: string
  color?: string
  description?: string
  createdAt: number
}

export type AnnotationKind = "important" | "wrong" | "note"
export type AnnotationOrigin = "ink" | "image-vision" | "pdf-import"

export interface AnnotationSelection {
  bbox: [number, number, number, number] // % of page
  text?: string
  strokes?: number[][][]                  // raw ink, ink origin only
}

export interface Annotation {
  id: string
  sourcePath: string
  page?: number
  kind: AnnotationKind
  origin: AnnotationOrigin
  selection: AnnotationSelection
  note?: string
  conceptRefs: string[]
  createdAt: number
}

export interface FlashcardRating { at: number; mastered: boolean }
export type FlashcardType = "qa" | "cloze"

export interface Flashcard {
  id: string
  conceptPath: string
  type: FlashcardType
  front: string
  back: string
  sourceRefs?: string[]
  ratings: FlashcardRating[]
  total: number
  correct: number
  lastReviewedAt?: number
  createdAt: number
}

export interface MasteryRow {
  conceptPath: string
  conceptLabel: string
  total: number
  correct: number
  lastReviewedAt?: number
}
```

## 3. Routing scaffold (`src/App.tsx` — Wave 0)

A `Page` enum gates the main content area. The icon sidebar gets two new items:

| Icon | Page | When enabled |
|---|---|---|
| 🏠 Overview | `overview` | always (when a project is open) |
| 📚 Study | `study` | when a source or concept is selected |

Existing pages (search / graph / chat / settings) stay; welcome screen now redirects to `overview` once a project loads.

## 4. Phases

### Phase A — Courses
**Owns:**
- `src/stores/course-store.ts`
- `src/lib/course-tagging.ts` + `course-tagging.test.ts`
- `src/components/course/{course-list,course-card,course-create-dialog,course-source-manager}.tsx`
- `src/components/overview/overview-page.tsx`
- Adds `case "overview":` branch to `App.tsx`

**Acceptance:**
1. Vault with two courses → two cards on overview.
2. Uploading a source while course X is active stamps `course: x` in its frontmatter.
3. Switching active course filters the source list.
4. Tests: course CRUD round-trips through `.llm-wiki/courses.json`; frontmatter assignment idempotent.

### Phase B — Annotation core (ink + gestures + persistence)
**Owns:**
- `src/stores/annotation-store.ts`
- `src/lib/annotation/ink-gestures.ts` + property tests
- `src/lib/annotation/pdf-text-pick.ts`
- `src/lib/annotation/persistence.ts` (jsonl append, dedupe by id)
- `src/components/study/canvas/{source-canvas,pdf-viewer,ink-overlay,annotation-toolbar,annotation-list,concept-reader}.tsx`
- `src/components/study/study-page.tsx` + `study-tabs.tsx` (with stub Mindmap/Flashcards tabs that Phase E/F fill in)
- Adds `case "study":` branch to `App.tsx`

**Gesture rules:**
- `triangle`: closed polyline (start≈end), Ramer-Douglas-Peucker simplification with eps=2% of bbox max → 3 dominant turns each with angle change > 40°, aspect 0.5–2.
- `cross`: exactly two strokes, segments cross at point that lies inside the inner 60% of each stroke's bbox; lengths within 2× of each other.
- `circle/lasso`: closed polyline with low corner count (<3 strong corners).
- `freehand`: fallback.

**Acceptance:**
1. Drawing △ over text in a PDF creates an `important` annotation; ✕ creates `wrong`.
2. Annotation list shows entries; reload preserves them via `.llm-wiki/annotations/<sourceHash>.jsonl`.
3. Geometric tests: 30+ stroke fixtures classified correctly.

### Phase E — Mindmap (parallel-safe with B)
**Owns:**
- `src/lib/mindmap/outline-llm.ts` + tests
- `src/lib/mindmap/cache.ts` (read/write `.llm-wiki/mindmaps/`)
- `src/components/study/mindmap/mindmap-view.tsx`
- The Mindmap tab inside `study-tabs.tsx` is owned by **B**; E only exports a default component B imports lazily.

**Acceptance:**
1. With a concept open, "Mindmap" tab shows interactive markmap.
2. Clicking a leaf navigates to that concept (router intent passed to parent).
3. Outline cached; "Regenerate" forces fresh LLM call.

### Phase F — Flashcards + Mastery (parallel-safe)
**Owns:**
- `src/stores/flashcard-store.ts`, `src/stores/mastery-store.ts`
- `src/lib/flashcards/{generate,scheduling,persistence}.ts` + tests
- `src/lib/mastery/render-md.ts` + tests
- `src/components/study/flashcards/{flashcard-deck-view,flashcard-study,mastery-summary}.tsx`
- The Flashcards tab inside `study-tabs.tsx` is owned by **B**; F exports a default component.

**Scheduling:**
```
priority(card) = (1 - correct/total) * recency_decay(now - lastReviewedAt)
recency_decay(Δms) = 0.5 ** (Δms / (3 * 24 * 3600_000))   # half-life 3 days
new card (total==0) → priority = 1.0 (always due)
```

**MASTERY.md format:**
```md
<!-- LLM-WIKI:MASTERY START -->
| Concept | Ratio | Last reviewed |
| --- | --- | --- |
| [[马尔可夫链]] | 3 / 5 | 2 days ago |
<!-- LLM-WIKI:MASTERY END -->
```
Only the fenced region is rewritten; user-authored content above/below is preserved.

**Acceptance:**
1. "Generate flashcards" creates 5–15 cards for the concept.
2. Study runner records ratings; `total/correct` increment; MASTERY.md regenerated.
3. Scheduling tests: due ordering deterministic for fixture clocks.

### Phase C — Annotation alt-inputs (after B)
**Owns:**
- `src/lib/annotation/image-vision.ts` (vision LLM prompt → `Annotation[]`)
- `src/lib/annotation/pdf-import.ts` (pdfjs `getAnnotations()` → schema)
- `src/components/study/canvas/import-buttons.tsx` (rendered inside annotation toolbar — toolbar gains a slot in B)

**Acceptance:**
1. "Upload photo" runs vision pipeline → adds annotations; cached by image hash to avoid recomputation.
2. "Import existing PDF annotations" adds entries from the PDF's annotation layer.

### Phase D — Annotation pipeline (after B)
**Owns:**
- `src/lib/annotation/pipeline.ts` (debounced post-processor)
- `src/lib/annotation/classify.ts` (LLM: objective vs subjective text split)
- `src/lib/user-md/append.ts` + tests (idempotent within 24h, safe under heading)
- Hook in `annotation-store` (added in B; B exports an `onAnnotationCreated` event the pipeline subscribes to).

**Acceptance:**
1. New annotation whose text isn't covered by wiki triggers a new concept page (reusing `enrich-wikilinks` ingest path).
2. Annotation note "I keep mixing this up" appends to `## Confusions` in `wiki/USER.md`.
3. `conceptRefs` populated via existing vector-search.

### Phase G — Polish
- i18n strings (zh + en) for every new UI surface.
- Lazy-load `markmap-view`, vision pipeline, flashcard study runner so overview cold start stays small.
- Update `README.md` / `README_CN.md` with the three new features.
- `npx tsc --build` clean, `npx vitest run` green, `npx vite build` succeeds, main shell ≤ 350 KB gzip.

## 5. Wave order

| Wave | Phases | Concurrency |
|---|---|---|
| 0 (this file) | scaffold types, route stub, dep install | sequential, controller |
| 1 | A, B, E, F | 4 parallel implementer subagents |
| 2 | C, D | 2 parallel implementer subagents (after B merges) |
| 3 | G | sequential |
| Final | repository-wide review + green check | sequential |

After each phase ships: `npx tsc --build` + `npx vitest run` + `npx vite build`.
After all phases: regression check + final review subagent.

## 6. Test budget
- Each phase adds 10–25 tests; total goal: **≥ 950 tests passing** at end (currently 870).

## 7. Risks (carried from plan)
- Geometric gesture FPs → toolbar lets user pick "force △/✕" mode.
- Vision cost → lazy + cached by image hash.
- Markmap aesthetics → outline is plain MD, swap to react-flow trivial later.
- LLM hallucinations in outline → drop bullets that don't fuzzy-match any wiki page.
- MASTERY.md user edits → fenced region only.
