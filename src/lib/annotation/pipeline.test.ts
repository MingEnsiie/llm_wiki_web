import { describe, it, expect, beforeEach, vi } from "vitest"
import type { Annotation } from "@/types/study"

let capturedHandler: ((a: Annotation) => void) | null = null
const unsubMock = vi.fn()

vi.mock("@/stores/annotation-store", () => ({
  onAnnotationCreated: vi.fn((h: (a: Annotation) => void) => {
    capturedHandler = h
    return unsubMock
  }),
}))

vi.mock("@/lib/embedding", () => ({
  searchByEmbedding: vi.fn(),
}))

vi.mock("./classify", () => ({
  classifyAnnotation: vi.fn(),
}))

vi.mock("@/lib/enrich-wikilinks", () => ({
  enrichWithWikilinks: vi.fn(),
}))

vi.mock("@/lib/user-md/append", () => ({
  appendToUserMd: vi.fn(),
}))

import { startAnnotationPipeline } from "./pipeline"
import { searchByEmbedding } from "@/lib/embedding"
import { classifyAnnotation } from "./classify"
import { enrichWithWikilinks } from "@/lib/enrich-wikilinks"
import { appendToUserMd } from "@/lib/user-md/append"
import { onAnnotationCreated } from "@/stores/annotation-store"

const mSearch = vi.mocked(searchByEmbedding)
const mClassify = vi.mocked(classifyAnnotation)
const mEnrich = vi.mocked(enrichWithWikilinks)
const mAppend = vi.mocked(appendToUserMd)
const mSubscribe = vi.mocked(onAnnotationCreated)

function ann(over: Partial<Annotation> & { meta?: { text?: string; tag?: "important" | "wrong" } } = {}): Annotation {
  return {
    id: "a1",
    sourcePath: "/src/a.pdf",
    kind: "note",
    origin: "ink",
    selection: { bbox: [0, 0, 1, 1] },
    conceptRefs: [],
    createdAt: 0,
    ...over,
  } as Annotation
}

async function flush() {
  await new Promise((r) => setTimeout(r, 0))
  await new Promise((r) => setTimeout(r, 0))
}

beforeEach(() => {
  capturedHandler = null
  unsubMock.mockReset()
  mSearch.mockReset()
  mClassify.mockReset()
  mEnrich.mockReset()
  mAppend.mockReset()
  mSubscribe.mockClear()
  mSearch.mockResolvedValue([])
})

describe("startAnnotationPipeline", () => {
  it("triggers enrichment for each conceptRef on objective verdict", async () => {
    mClassify.mockResolvedValue({
      kind: "objective",
      rationale: "factual",
      conceptRefs: ["wiki/a.md", "wiki/b.md"],
    })
    startAnnotationPipeline({ wikiRoot: "/wiki" })
    capturedHandler!(ann({ meta: { text: "what is foo" } }))
    await flush()
    expect(mEnrich).toHaveBeenCalledTimes(2)
    expect(mEnrich.mock.calls[0][1]).toBe("wiki/a.md")
    expect(mEnrich.mock.calls[1][1]).toBe("wiki/b.md")
    expect(mAppend).not.toHaveBeenCalled()
  })

  it("appends to Confusions when tag is wrong", async () => {
    mClassify.mockResolvedValue({ kind: "subjective", rationale: "", conceptRefs: [] })
    startAnnotationPipeline({ wikiRoot: "/wiki" })
    capturedHandler!(ann({ meta: { text: "x", tag: "wrong" } }))
    await flush()
    expect(mAppend).toHaveBeenCalledWith("/wiki", "Confusions", "x")
  })

  it("appends to Goals when tag is important", async () => {
    mClassify.mockResolvedValue({ kind: "subjective", rationale: "", conceptRefs: [] })
    startAnnotationPipeline({ wikiRoot: "/wiki" })
    capturedHandler!(ann({ meta: { text: "x", tag: "important" } }))
    await flush()
    expect(mAppend).toHaveBeenCalledWith("/wiki", "Goals", "x")
  })

  it("appends to Confusions when rationale mentions confusion", async () => {
    mClassify.mockResolvedValue({ kind: "subjective", rationale: "user is confused", conceptRefs: [] })
    startAnnotationPipeline({ wikiRoot: "/wiki" })
    capturedHandler!(ann({ meta: { text: "x" } }))
    await flush()
    expect(mAppend).toHaveBeenCalledWith("/wiki", "Confusions", "x")
  })

  it("defaults subjective to Preferences", async () => {
    mClassify.mockResolvedValue({ kind: "subjective", rationale: "likes blue", conceptRefs: [] })
    startAnnotationPipeline({ wikiRoot: "/wiki" })
    capturedHandler!(ann({ meta: { text: "x" } }))
    await flush()
    expect(mAppend).toHaveBeenCalledWith("/wiki", "Preferences", "x")
  })

  it("skips when meta.text is empty", async () => {
    startAnnotationPipeline({ wikiRoot: "/wiki" })
    capturedHandler!(ann({ meta: { text: "" } }))
    await flush()
    expect(mClassify).not.toHaveBeenCalled()
    expect(mEnrich).not.toHaveBeenCalled()
    expect(mAppend).not.toHaveBeenCalled()
  })

  it("does not stop on individual enrichment failure", async () => {
    mClassify.mockResolvedValue({
      kind: "objective",
      rationale: "r",
      conceptRefs: ["wiki/a.md", "wiki/b.md", "wiki/c.md"],
    })
    mEnrich
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("boom2"))
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    startAnnotationPipeline({ wikiRoot: "/wiki" })
    capturedHandler!(ann({ meta: { text: "q" } }))
    await flush()
    expect(mEnrich).toHaveBeenCalledTimes(3)
    warn.mockRestore()
  })

  it("unsubscribe is returned from store and stops further dispatch", async () => {
    const unsub = startAnnotationPipeline({ wikiRoot: "/wiki" })
    expect(typeof unsub).toBe("function")
    unsub()
    expect(unsubMock).toHaveBeenCalledTimes(1)
  })
})
