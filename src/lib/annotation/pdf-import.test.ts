import { describe, it, expect, vi, beforeEach } from "vitest"

interface FakeAnnotation {
  subtype: string
  rect?: number[]
  quadPoints?: number[]
  contents?: string
}

interface FakePage {
  annotations: FakeAnnotation[]
  width?: number
  height?: number
}

const { mockGetDocument } = vi.hoisted(() => ({ mockGetDocument: vi.fn() }))

vi.mock("pdfjs-dist", () => ({
  getDocument: mockGetDocument,
  GlobalWorkerOptions: { workerSrc: "" },
}))

vi.mock("pdfjs-dist/build/pdf.worker.mjs?url", () => ({ default: "" }))

import { importPdfAnnotations } from "./pdf-import"

function makeDoc(pages: FakePage[]) {
  return {
    promise: Promise.resolve({
      numPages: pages.length,
      getPage: async (i: number) => {
        const pg = pages[i - 1]
        return {
          getViewport: () => ({ width: pg.width ?? 100, height: pg.height ?? 200 }),
          getAnnotations: async () => pg.annotations,
        }
      },
    }),
  }
}

beforeEach(() => {
  mockGetDocument.mockReset()
})

describe("importPdfAnnotations", () => {
  it("returns [] for empty doc", async () => {
    mockGetDocument.mockReturnValue(makeDoc([]))
    const out = await importPdfAnnotations(new ArrayBuffer(0), "/p/x.pdf")
    expect(out).toEqual([])
  })

  it("maps subtypes correctly", async () => {
    mockGetDocument.mockReturnValue(
      makeDoc([
        {
          width: 100,
          height: 200,
          annotations: [
            { subtype: "Highlight", rect: [0, 0, 50, 100], contents: "h" },
            { subtype: "Underline", rect: [0, 0, 10, 10] },
            { subtype: "StrikeOut", rect: [0, 0, 10, 10] },
            { subtype: "Text", rect: [0, 0, 10, 10], contents: "note text" },
            { subtype: "FreeText", rect: [0, 0, 10, 10] },
            { subtype: "Square", rect: [0, 0, 10, 10] },
            { subtype: "Circle", rect: [0, 0, 10, 10] },
            { subtype: "Ink", rect: [0, 0, 10, 10] },
          ],
        },
      ]),
    )
    const out = await importPdfAnnotations(new ArrayBuffer(0), "/p/x.pdf")
    expect(out).toHaveLength(8)
    expect(out.map((a) => a.kind)).toEqual([
      "note",
      "note",
      "wrong",
      "note",
      "note",
      "important",
      "important",
      "note",
    ])
    for (const a of out) {
      expect(a.origin).toBe("pdf-import")
      expect(a.sourcePath).toBe("/p/x.pdf")
      expect(a.page).toBe(1)
      expect(a.selection.bbox.every((n) => n >= 0 && n <= 1)).toBe(true)
    }
    expect(out[0].selection.text).toBe("h")
    expect(out[3].note).toBe("note text")
  })

  it("handles multi-page documents and assigns 1-based page numbers", async () => {
    mockGetDocument.mockReturnValue(
      makeDoc([
        { annotations: [{ subtype: "Highlight", rect: [0, 0, 10, 10] }] },
        { annotations: [] },
        { annotations: [{ subtype: "StrikeOut", rect: [0, 0, 10, 10] }] },
      ]),
    )
    const out = await importPdfAnnotations(new ArrayBuffer(0), "/p/x.pdf")
    expect(out).toHaveLength(2)
    expect(out[0].page).toBe(1)
    expect(out[1].page).toBe(3)
  })

  it("normalizes rect to 0..1 by viewport width/height", async () => {
    mockGetDocument.mockReturnValue(
      makeDoc([
        {
          width: 200,
          height: 400,
          annotations: [
            { subtype: "Highlight", rect: [50, 100, 150, 300] },
          ],
        },
      ]),
    )
    const out = await importPdfAnnotations(new ArrayBuffer(0), "/p/x.pdf")
    expect(out).toHaveLength(1)
    const [x, y, w, h] = out[0].selection.bbox
    expect(x).toBeCloseTo(0.25, 5)
    expect(y).toBeCloseTo(0.25, 5)
    expect(w).toBeCloseTo(0.5, 5)
    expect(h).toBeCloseTo(0.5, 5)
  })
})
