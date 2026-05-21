/**
 * PPTX → Markdown via JSZip + DOMParser. Mirrors the Rust slide-by-slide
 * extraction logic from the desktop edition.
 */
import { readFileBytes } from "../fs/fsa-adapter"

export async function extractPptxText(absPath: string): Promise<string> {
  const JSZip = (await import("jszip")).default
  const bytes = await readFileBytes(absPath)
  const zip = await JSZip.loadAsync(bytes)
  const slides = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => slideIndex(a) - slideIndex(b))
  const parser = new DOMParser()
  const out: string[] = []
  for (const name of slides) {
    const xml = await zip.file(name)!.async("text")
    const doc = parser.parseFromString(xml, "application/xml")
    const idx = slideIndex(name)
    out.push(`\n\n---\n## Slide ${idx}\n`)
    const paragraphs = Array.from(doc.getElementsByTagName("a:p"))
    for (const p of paragraphs) {
      const runs = Array.from(p.getElementsByTagName("a:t"))
        .map((t) => t.textContent || "")
        .join("")
        .trim()
      if (runs) out.push(runs)
    }
  }
  return out.join("\n")
}

function slideIndex(path: string): number {
  const m = /slide(\d+)\.xml$/.exec(path)
  return m ? parseInt(m[1], 10) : 0
}
