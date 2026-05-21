import type * as pdfjs from "pdfjs-dist"

interface TextItemLike {
  str?: string
  transform?: number[]
  width?: number
  height?: number
}

export async function pickTextInBBox(
  pdf: pdfjs.PDFDocumentProxy,
  page: number,
  bbox: [number, number, number, number],
): Promise<string> {
  const pg = await pdf.getPage(page)
  const viewport = pg.getViewport({ scale: 1 })
  const tc = await pg.getTextContent()

  const [bx, by, bw, bh] = bbox
  const x0 = bx * viewport.width
  const y0 = by * viewport.height
  const x1 = (bx + bw) * viewport.width
  const y1 = (by + bh) * viewport.height

  type Picked = { str: string; x: number; y: number }
  const picks: Picked[] = []
  for (const it of tc.items as TextItemLike[]) {
    if (!it.str || !it.transform) continue
    const tx = it.transform[4]
    const tyPdf = it.transform[5]
    const w = it.width ?? 0
    const h = it.height ?? 0
    const cxPdf = tx + w / 2
    const cyPdf = tyPdf + h / 2
    const cx = cxPdf
    const cy = viewport.height - cyPdf
    if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) {
      picks.push({ str: it.str, x: cx, y: cy })
    }
  }

  picks.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 4) return a.y - b.y
    return a.x - b.x
  })
  return picks
    .map((p) => p.str)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
}
