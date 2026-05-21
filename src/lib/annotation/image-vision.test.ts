import { describe, it, expect, vi, beforeEach } from "vitest"

const { mockStreamChat } = vi.hoisted(() => ({ mockStreamChat: vi.fn() }))
vi.mock("@/lib/llm-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/llm-client")>(
    "@/lib/llm-client",
  )
  return { ...actual, streamChat: mockStreamChat }
})

import { extractAnnotationsFromImage } from "./image-vision"

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function makeBlob(): Blob {
  return new Blob([PNG_BYTES], { type: "image/png" })
}

beforeEach(() => {
  mockStreamChat.mockReset()
})

describe("extractAnnotationsFromImage", () => {
  it("parses well-formed JSON and returns Annotations", async () => {
    mockStreamChat.mockImplementation(async (_c, _m, cb) => {
      cb.onToken(
        JSON.stringify({
          annotations: [
            { mark: "highlight", x: 0.1, y: 0.2, w: 0.3, h: 0.05, text: "alpha" },
          ],
        }),
      )
      cb.onDone()
    })

    const out = await extractAnnotationsFromImage(makeBlob(), "/p/img.png")
    expect(out).toHaveLength(1)
    expect(out[0].sourcePath).toBe("/p/img.png")
    expect(out[0].origin).toBe("image-vision")
    expect(out[0].kind).toBe("note")
    expect(out[0].selection.bbox).toEqual([0.1, 0.2, 0.3, 0.05])
    expect(out[0].selection.text).toBe("alpha")
    expect(typeof out[0].id).toBe("string")
    expect(out[0].id.length).toBeGreaterThan(0)
    expect(typeof out[0].createdAt).toBe("number")
  })

  it("handles markdown code-fenced JSON", async () => {
    mockStreamChat.mockImplementation(async (_c, _m, cb) => {
      cb.onToken("```json\n")
      cb.onToken(
        JSON.stringify({
          annotations: [
            { mark: "triangle", x: 0, y: 0, w: 0.1, h: 0.1, text: "key" },
          ],
        }),
      )
      cb.onToken("\n```")
      cb.onDone()
    })

    const out = await extractAnnotationsFromImage(makeBlob(), "/p/img.png")
    expect(out).toHaveLength(1)
    expect(out[0].kind).toBe("important")
  })

  it("returns [] on parse error", async () => {
    mockStreamChat.mockImplementation(async (_c, _m, cb) => {
      cb.onToken("not json at all")
      cb.onDone()
    })

    const out = await extractAnnotationsFromImage(makeBlob(), "/p/img.png")
    expect(out).toEqual([])
  })

  it("classifies triangle/cross/highlight correctly", async () => {
    mockStreamChat.mockImplementation(async (_c, _m, cb) => {
      cb.onToken(
        JSON.stringify({
          annotations: [
            { mark: "triangle", x: 0, y: 0, w: 0.1, h: 0.1 },
            { mark: "cross", x: 0.1, y: 0.1, w: 0.1, h: 0.1 },
            { mark: "highlight", x: 0.2, y: 0.2, w: 0.1, h: 0.1 },
          ],
        }),
      )
      cb.onDone()
    })

    const out = await extractAnnotationsFromImage(makeBlob(), "/p/img.png")
    expect(out.map((a) => a.kind)).toEqual(["important", "wrong", "note"])
  })
})
