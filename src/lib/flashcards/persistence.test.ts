import { describe, it, expect, vi, afterEach } from "vitest"
import { realFs, createTempProject, writeFileRaw, fileExists } from "@/test-helpers/fs-temp"
import fs from "node:fs/promises"
import path from "node:path"
import type { Flashcard } from "@/types/study"

vi.mock("@/commands/fs", () => ({
  ...realFs,
  fileExists: async (p: string) => {
    try {
      await fs.access(p)
      return true
    } catch {
      return false
    }
  },
}))

import { conceptSlug, loadDeck, saveDeck, loadAllDecks } from "./persistence"

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  while (cleanups.length) {
    const c = cleanups.pop()
    if (c) await c()
  }
})

function card(id: string, conceptPath: string): Flashcard {
  return {
    id,
    conceptPath,
    type: "qa",
    front: `Q ${id}`,
    back: `A ${id}`,
    ratings: [],
    total: 0,
    correct: 0,
    createdAt: 1000,
  }
}

describe("conceptSlug", () => {
  it("strips project root and converts / to __", () => {
    expect(conceptSlug("/proj/wiki/concepts/rope.md", "/proj")).toBe("wiki__concepts__rope")
    expect(conceptSlug("/proj/wiki/concepts/sub/dir/foo.md", "/proj/")).toBe(
      "wiki__concepts__sub__dir__foo",
    )
  })

  it("leaves absolute paths intact when project prefix doesn't match", () => {
    expect(conceptSlug("/other/wiki/concepts/x.md", "/proj")).toBe("__other__wiki__concepts__x")
  })
})

describe("loadDeck", () => {
  it("returns [] when the deck file is missing", async () => {
    const tmp = await createTempProject("flash")
    cleanups.push(tmp.cleanup)
    expect(await loadDeck(tmp.path, `${tmp.path}/wiki/concepts/x.md`)).toEqual([])
  })

  it("returns [] for malformed JSON and warns", async () => {
    const tmp = await createTempProject("flash")
    cleanups.push(tmp.cleanup)
    const concept = `${tmp.path}/wiki/concepts/x.md`
    const slug = conceptSlug(concept, tmp.path)
    await writeFileRaw(`${tmp.path}/.llm-wiki/flashcards/${slug}.json`, "{not json")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(await loadDeck(tmp.path, concept)).toEqual([])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it("tolerates legacy {cards: [...]} envelope", async () => {
    const tmp = await createTempProject("flash")
    cleanups.push(tmp.cleanup)
    const concept = `${tmp.path}/wiki/concepts/x.md`
    const slug = conceptSlug(concept, tmp.path)
    const c = card("a", concept)
    await writeFileRaw(
      `${tmp.path}/.llm-wiki/flashcards/${slug}.json`,
      JSON.stringify({ cards: [c] }),
    )
    const out = await loadDeck(tmp.path, concept)
    expect(out).toHaveLength(1)
    expect(out[0].id).toBe("a")
  })
})

describe("saveDeck", () => {
  it("round-trips through saveDeck/loadDeck", async () => {
    const tmp = await createTempProject("flash")
    cleanups.push(tmp.cleanup)
    const concept = `${tmp.path}/wiki/concepts/x.md`
    const cards = [card("a", concept), card("b", concept)]
    await saveDeck(tmp.path, concept, cards)
    const slug = conceptSlug(concept, tmp.path)
    expect(await fileExists(`${tmp.path}/.llm-wiki/flashcards/${slug}.json`)).toBe(true)
    expect(await loadDeck(tmp.path, concept)).toEqual(cards)
  })
})

describe("loadAllDecks", () => {
  it("returns {} when flashcards dir is missing", async () => {
    const tmp = await createTempProject("flash")
    cleanups.push(tmp.cleanup)
    expect(await loadAllDecks(tmp.path)).toEqual({})
  })

  it("loads multiple decks keyed by concept path", async () => {
    const tmp = await createTempProject("flash")
    cleanups.push(tmp.cleanup)
    const c1 = `${tmp.path}/wiki/concepts/a.md`
    const c2 = `${tmp.path}/wiki/concepts/sub/b.md`
    await saveDeck(tmp.path, c1, [card("1", c1)])
    await saveDeck(tmp.path, c2, [card("2", c2)])
    const all = await loadAllDecks(tmp.path)
    expect(Object.keys(all).sort()).toEqual([c1, c2].sort())
    expect(all[c1][0].id).toBe("1")
    expect(all[c2][0].id).toBe("2")
  })
})
