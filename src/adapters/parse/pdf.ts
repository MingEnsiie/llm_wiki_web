/**
 * PDF text extraction via pdfjs-dist (WASM-free pure JS bundle).
 */
import { readFileBytes } from "../fs/fsa-adapter"

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null

async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then(async (mod) => {
      // Vite serves the worker as a separate chunk.
      const workerSrc = (
        await import("pdfjs-dist/build/pdf.worker.mjs?url")
      ).default
      mod.GlobalWorkerOptions.workerSrc = workerSrc
      return mod
    })
  }
  return pdfjsPromise
}

export async function extractPdfText(absPath: string): Promise<string> {
  const pdfjs = await getPdfjs()
  const bytes = await readFileBytes(absPath)
  const doc = await pdfjs.getDocument({ data: bytes }).promise
  const out: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const tc = await page.getTextContent()
    const text = tc.items
      .map((it) => {
        const o = it as { str?: string }
        return o.str ?? ""
      })
      .join(" ")
    out.push(`\n\n---\n## Page ${i}\n\n${text}`)
  }
  return out.join("\n")
}
