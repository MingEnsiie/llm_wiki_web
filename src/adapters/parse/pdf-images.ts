/**
 * PDF embedded image extraction. Mirrors the Rust
 * `extract_source_images` command shape: returns base64 PNG payloads
 * plus position metadata so the vision-caption pipeline can post each
 * image to a vision LLM.
 */
import { readFileBytes } from "../fs/fsa-adapter"

export interface ExtractedImage {
  base64: string
  mimeType: string
  pageIndex: number
  imageIndex: number
  width: number
  height: number
  hash: string
}

export async function extractPdfImages(
  absPath: string,
): Promise<ExtractedImage[]> {
  const pdfjs = await import("pdfjs-dist")
  const workerSrc = (await import("pdfjs-dist/build/pdf.worker.mjs?url"))
    .default
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc

  const bytes = await readFileBytes(absPath)
  const doc = await pdfjs.getDocument({ data: bytes }).promise
  const out: ExtractedImage[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const ops = await page.getOperatorList()
    const fns = ops.fnArray
    const args = ops.argsArray
    let imgIdx = 0
    for (let k = 0; k < fns.length; k++) {
      if (fns[k] !== pdfjs.OPS.paintImageXObject) continue
      const objId = args[k][0] as string
      try {
        const img = (page.objs as { get: (id: string) => { data: Uint8Array; width: number; height: number } | null }).get(objId)
        if (!img || !img.data || !img.width || !img.height) continue
        const canvas = document.createElement("canvas")
        canvas.width = img.width
        canvas.height = img.height
        const ctx = canvas.getContext("2d")!
        const id = ctx.createImageData(img.width, img.height)
        // pdfjs gives us RGB or RGBA depending on the source.
        const src: Uint8Array = img.data
        const dst = id.data
        if (src.length === img.width * img.height * 4) {
          dst.set(src)
        } else if (src.length === img.width * img.height * 3) {
          for (let p = 0, q = 0; p < src.length; p += 3, q += 4) {
            dst[q] = src[p]
            dst[q + 1] = src[p + 1]
            dst[q + 2] = src[p + 2]
            dst[q + 3] = 255
          }
        } else {
          continue
        }
        ctx.putImageData(id, 0, 0)
        const dataUrl = canvas.toDataURL("image/png")
        const base64 = dataUrl.slice("data:image/png;base64,".length)
        const hash = await sha256Hex(base64)
        out.push({
          base64,
          mimeType: "image/png",
          pageIndex: i - 1,
          imageIndex: imgIdx,
          width: img.width,
          height: img.height,
          hash,
        })
        imgIdx++
      } catch {
        /* skip un-resolvable image */
      }
    }
  }
  return out
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(s),
  )
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}
