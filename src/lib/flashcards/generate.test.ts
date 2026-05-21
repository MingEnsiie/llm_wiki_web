import { describe, it, expect, beforeEach, vi } from "vitest"
import type { LlmConfig } from "@/stores/wiki-store"

vi.mock("@/lib/llm-client", () => ({
  streamChat: vi.fn(),
}))

import { generateFlashcards } from "./generate"
import { streamChat } from "@/lib/llm-client"

const mockStreamChat = vi.mocked(streamChat)

function fakeLlm(): LlmConfig {
  return {
    provider: "openai",
    apiKey: "k",
    model: "m",
    ollamaUrl: "",
    customEndpoint: "",
    maxContextSize: 128000,
  }
}

function returns(text: string) {
  mockStreamChat.mockImplementation(async (_c, _m, callbacks) => {
    callbacks.onToken(text)
    callbacks.onDone()
  })
}

beforeEach(() => {
  mockStreamChat.mockReset()
})

describe("generateFlashcards", () => {
  it("parses a clean JSON array into Flashcards", async () => {
    returns(
      JSON.stringify([
        { type: "qa", front: "What is X?", back: "X is a thing." },
        { type: "cloze", front: "Y is {{c1::hidden}}", back: "Y is hidden" },
      ]),
    )
    const cards = await generateFlashcards({
      llmConfig: fakeLlm(),
      conceptPath: "/p/wiki/concepts/x.md",
      conceptBody: "# X\n\nDefinition of X.",
    })
    expect(cards).toHaveLength(2)
    expect(cards[0].id).toMatch(/.+/)
    expect(cards[0].type).toBe("qa")
    expect(cards[0].conceptPath).toBe("/p/wiki/concepts/x.md")
    expect(cards[0].total).toBe(0)
    expect(cards[0].correct).toBe(0)
    expect(cards[1].type).toBe("cloze")
  })

  it("recovers JSON wrapped in a markdown code fence", async () => {
    returns(
      "Sure, here you go:\n\n```json\n" +
        JSON.stringify([{ type: "qa", front: "Q", back: "A" }]) +
        "\n```\n",
    )
    const cards = await generateFlashcards({
      llmConfig: fakeLlm(),
      conceptPath: "/p/wiki/concepts/x.md",
      conceptBody: "Body",
    })
    expect(cards).toHaveLength(1)
    expect(cards[0].front).toBe("Q")
  })

  it("drops invalid entries (missing front/back, wrong type)", async () => {
    returns(
      JSON.stringify([
        { type: "qa", front: "Good", back: "OK" },
        { type: "qa", front: "", back: "no front" },
        { type: "qa", front: "no back", back: "" },
        { type: "weird", front: "still keeps", back: "as qa" },
        "string-not-object",
        null,
      ]),
    )
    const cards = await generateFlashcards({
      llmConfig: fakeLlm(),
      conceptPath: "/p/x.md",
      conceptBody: "",
    })
    expect(cards.map((c) => c.front)).toEqual(["Good", "still keeps"])
    expect(cards[1].type).toBe("qa") // unknown type falls back to qa
  })

  it("returns [] when the model output is not parseable JSON", async () => {
    returns("Sorry, I cannot help with that.")
    const cards = await generateFlashcards({
      llmConfig: fakeLlm(),
      conceptPath: "/p/x.md",
      conceptBody: "",
    })
    expect(cards).toEqual([])
  })

  it("carries frontmatter `sources:` onto every card", async () => {
    returns(JSON.stringify([{ type: "qa", front: "Q", back: "A" }]))
    const body = "---\nsources:\n  - raw/sources/a.pdf\n  - raw/sources/b.pdf\n---\n\n# X\nBody"
    const cards = await generateFlashcards({
      llmConfig: fakeLlm(),
      conceptPath: "/p/wiki/concepts/x.md",
      conceptBody: body,
    })
    expect(cards[0].sourceRefs).toEqual(["raw/sources/a.pdf", "raw/sources/b.pdf"])
  })
})
