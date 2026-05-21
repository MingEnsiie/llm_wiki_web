import { describe, it, expect, beforeEach, vi } from "vitest"
import type { LlmConfig } from "@/stores/wiki-store"

vi.mock("@/lib/llm-client", () => ({
  streamChat: vi.fn(),
}))

import { generateOutline, postProcessOutline } from "./outline-llm"
import { streamChat } from "@/lib/llm-client"

const mockStreamChat = vi.mocked(streamChat)

function fakeLlmConfig(): LlmConfig {
  return {
    provider: "openai",
    apiKey: "test-key",
    model: "gpt-4",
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

describe("generateOutline (LLM pass-through)", () => {
  it("returns the LLM's outline verbatim when it already conforms", async () => {
    const outline = "# Rope\n\n- one\n  - two\n- three\n"
    returns(outline)
    const result = await generateOutline({
      llmConfig: fakeLlmConfig(),
      conceptName: "Rope",
      conceptBody: "Body",
      neighbours: [],
    })
    expect(result.trim()).toBe(outline.trim())
  })
})

describe("postProcessOutline", () => {
  it("strips surrounding code fences and normalises blank lines", () => {
    const raw = "```markdown\n# Rope\n\n\n\n- a\n\n\n- b\n```\n"
    const out = postProcessOutline(raw, "Rope")
    expect(out.startsWith("# Rope")).toBe(true)
    expect(out).not.toContain("```")
    expect(out).not.toMatch(/\n{3,}/)
  })

  it("drops non-bullet preamble before the outline", () => {
    const raw = "Sure, here is your outline:\n\nLet me explain.\n\n# Rope\n- a\n- b"
    const out = postProcessOutline(raw, "Rope")
    expect(out).toBe("# Rope\n- a\n- b")
  })

  it("drops [[wikilinks]] whose targets are not in the allowlist (replaces with plain text)", () => {
    const raw = "# Rope\n- intro to [[Knot]]\n- see [[Unknown Page]]\n"
    const out = postProcessOutline(raw, "Rope", new Set(["Knot"]))
    expect(out).toContain("[[Knot]]")
    expect(out).not.toContain("[[Unknown Page]]")
    expect(out).toContain("Unknown Page")
  })

  it("prepends `# <conceptName>` heading if the LLM omits it", () => {
    const raw = "- bullet one\n- bullet two\n"
    const out = postProcessOutline(raw, "Rope")
    expect(out.startsWith("# Rope")).toBe(true)
    expect(out).toContain("- bullet one")
  })

  it("normalises `*` bullets to `-`", () => {
    const raw = "# Rope\n* a\n  * b\n"
    const out = postProcessOutline(raw, "Rope")
    expect(out).toContain("- a")
    expect(out).toContain("  - b")
    expect(out).not.toContain("* ")
  })
})
