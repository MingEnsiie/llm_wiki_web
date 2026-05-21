import type { Annotation, AnnotationKind, AnnotationSelection } from "@/types/study"

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null
async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then(async (mod) => {
      const workerSrc = (await import("pdfjs-dist/build/pdf.worker.mjs?url"))
        .default
      mod.GlobalWorkerOptions.workerSrc = workerSrc
      return mod
    })
  }
  return pdfjsPromise
}

interface PdfAnnotationLike {
  subtype?: string
  rect?: number[]
  quadPoints?: number[]
  contents?: string
  contentsObj?: { str?: string }
}

interface ViewportLike {
  width: number
  height: number
}

function mapSubtype(subtype: string): AnnotationKind {
  switch (subtype) {
    case "StrikeOut":
      return "wrong"
    case "Square":
    case "Circle":
      return "important"
    case "Highlight":
    case "Underline":
    case "Text":
    case "FreeText":
    case "Ink":
    default:
      return "note"
  }
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  if (n < 0) return 0
  if (n > 1) return 1
  return n
}

function rectsFromAnnotation(
  ann: PdfAnnotationLike,
  vp: ViewportLike,
): Array<[number, number, number, number]> {
  const rects: Array<[number, number, number, number]> = []
  const W = vp.width
  const H = vp.height
  if (W <= 0 || H <= 0) return rects

  const qp = ann.quadPoints
  if (Array.isArray(qp) && qp.length >= 8) {
    for (let i = 0; i + 7 < qp.length; i += 8) {
      const xs = [qp[i], qp[i + 2], qp[i + 4], qp[i + 6]]
      const ys = [qp[i + 1], qp[i + 3], qp[i + 5], qp[i + 7]]
      const minX = Math.min(...xs)
      const maxX = Math.max(...xs)
      const minY = Math.min(...ys)
      const maxY = Math.max(...ys)
      rects.push([
        clamp01(minX / W),
        clamp01(1 - maxY / H),
        clamp01((maxX - minX) / W),
        clamp01((maxY - minY) / H),
      ])
    }
    if (rects.length > 0) return rects
  }

  const r = ann.rect
  if (Array.isArray(r) && r.length >= 4) {
    const [x1, y1, x2, y2] = r
    const minX = Math.min(x1, x2)
    const maxX = Math.max(x1, x2)
    const minY = Math.min(y1, y2)
    const maxY = Math.max(y1, y2)
    rects.push([
      clamp01(minX / W),
      clamp01(1 - maxY / H),
      clamp01((maxX - minX) / W),
      clamp01((maxY - minY) / H),
    ])
  }
  return rects
}

export async function importPdfAnnotations(
  pdfBytes: ArrayBuffer,
  sourcePath: string,
): Promise<Annotation[]> {
  const pdfjs = await getPdfjs()
  const doc = await pdfjs.getDocument({ data: pdfBytes }).promise
  const out: Annotation[] = []
  const now = Date.now()

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const viewport = page.getViewport({ scale: 1 }) as unknown as ViewportLike
    const annots = ((await page.getAnnotations()) as unknown) as PdfAnnotationLike[]
    for (const a of annots) {
      const subtype = String(a.subtype ?? "")
      if (!subtype) continue
      const rects = rectsFromAnnotation(a, viewport)
      if (rects.length === 0) continue
      const kind = mapSubtype(subtype)
      const text = a.contents ?? a.contentsObj?.str ?? ""
      const first = rects[0]
      const selection: AnnotationSelection = {
        bbox: first,
        text: text || undefined,
      }
      const ann: Annotation = {
        id: crypto.randomUUID(),
        sourcePath,
        page: p,
        kind,
        origin: "pdf-import",
        selection,
        note: text || undefined,
        conceptRefs: [],
        createdAt: now,
      }
      out.push(ann)
    }
  }
  return out
}
