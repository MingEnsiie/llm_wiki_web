import { describe, it, expect, beforeEach, vi } from "vitest"
import type { Annotation } from "@/types/study"

vi.mock("@/lib/llm-client", () => ({
  streamChat: vi.fn(),
}))

import { classifyAnnotation } from "./classify"
import { streamChat } from "@/lib/llm-client"

const mockStreamChat = vi.mocked(streamChat)

function returns(text: string) {
  mockStreamChat.mockImplementation(async (_c, _m, cb) => {
    cb.onToken(text)
    cb.onDone()
  })
}

function annotation(over: Partial<Annotation> = {}): Annotation {
  return {
    id: "a1",
    sourcePath: "/src/a.pdf",
    kind: "note",
    origin: "ink",
    selection: { bbox: [0, 0, 1, 1] },
    conceptRefs: [],
    createdAt: 0,
    ...over,
  }
}

beforeEach(() => {
  mockStreamChat.mockReset()
})

const neighbours = [
  { path: "wiki/a.md", snippet: "alpha" },
  { path: "wiki/b.md", snippet: "beta" },
]

describe("classifyAnnotation", () => {
  it("returns objective verdict with limited conceptRefs", async () => {
    returns(
      `{"kind":"objective","rationale":"factual gap","conceptRefs":["wiki/a.md","wiki/x.md"]}`,
    )
    const r = await classifyAnnotation(annotation(), neighbours)
    expect(r.kind).toBe("objective")
    expect(r.rationale).toBe("factual gap")
    expect(r.conceptRefs).toEqual(["wiki/a.md"])
  })

  it("returns subjective verdict", async () => {
    returns(
      `{"kind":"subjective","rationale":"personal preference","conceptRefs":[]}`,
    )
    const r = await classifyAnnotation(annotation(), neighbours)
    expect(r.kind).toBe("subjective")
    expect(r.conceptRefs).toEqual([])
  })

  it("strips ```json fences", async () => {
    returns(
      "```json\n{\"kind\":\"objective\",\"rationale\":\"r\",\"conceptRefs\":[\"wiki/b.md\"]}\n```",
    )
    const r = await classifyAnnotation(annotation(), neighbours)
    expect(r.kind).toBe("objective")
    expect(r.conceptRefs).toEqual(["wiki/b.md"])
  })

  it("falls back on malformed JSON", async () => {
    returns("not json at all {{{")
    const r = await classifyAnnotation(annotation(), neighbours)
    expect(r).toEqual({
      kind: "subjective",
      rationale: "parse-failure",
      conceptRefs: [],
    })
  })

  it("filters conceptRefs not in neighbour paths", async () => {
    returns(
      `{"kind":"objective","rationale":"r","conceptRefs":["wiki/unknown.md","wiki/a.md","wiki/b.md"]}`,
    )
    const r = await classifyAnnotation(annotation(), neighbours)
    expect(r.conceptRefs).toEqual(["wiki/a.md", "wiki/b.md"])
  })
})
