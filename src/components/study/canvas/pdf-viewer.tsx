import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { convertFileSrc } from "@tauri-apps/api/core"

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null
async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then(async (mod) => {
      const workerSrc = (
        await import("pdfjs-dist/build/pdf.worker.mjs?url")
      ).default
      mod.GlobalWorkerOptions.workerSrc = workerSrc
      return mod
    })
  }
  return pdfjsPromise
}

interface PdfViewerProps {
  sourcePath: string
  page: number
  onPageChange: (page: number) => void
  onReady?: (info: { pdf: import("pdfjs-dist").PDFDocumentProxy; numPages: number }) => void
  onViewportChange?: (vp: { width: number; height: number }) => void
  scale?: number
}

export function PdfViewer({
  sourcePath,
  page,
  onPageChange,
  onReady,
  onViewportChange,
  scale = 1.25,
}: PdfViewerProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const pdfRef = useRef<import("pdfjs-dist").PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    setError(null)
    setLoading(true)
    ;(async () => {
      try {
        const pdfjs = await getPdfjs()
        const url = convertFileSrc(sourcePath)
        const res = await fetch(url)
        if (!res.ok) throw new Error(`fetch failed: ${res.status}`)
        const buf = await res.arrayBuffer()
        if (cancelled) return
        const doc = await pdfjs.getDocument({ data: buf }).promise
        if (cancelled) {
          doc.destroy()
          return
        }
        pdfRef.current = doc
        setNumPages(doc.numPages)
        onReady?.({ pdf: doc, numPages: doc.numPages })
      } catch (e) {
        if (!cancelled) setError(String(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
      pdfRef.current?.destroy().catch(() => {})
      pdfRef.current = null
    }
  }, [sourcePath, onReady])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const pdf = pdfRef.current
      const canvas = canvasRef.current
      if (!pdf || !canvas) return
      if (page < 1 || page > pdf.numPages) return
      const pg = await pdf.getPage(page)
      if (cancelled) return
      const viewport = pg.getViewport({ scale })
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      const ratio = window.devicePixelRatio || 1
      canvas.width = Math.floor(viewport.width * ratio)
      canvas.height = Math.floor(viewport.height * ratio)
      canvas.style.width = `${viewport.width}px`
      canvas.style.height = `${viewport.height}px`
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, viewport.width, viewport.height)
      await pg.render({ canvasContext: ctx, viewport }).promise
      if (cancelled) return
      onViewportChange?.({ width: viewport.width, height: viewport.height })
    })()
    return () => {
      cancelled = true
    }
  }, [page, scale, numPages, onViewportChange])

  return (
    <div className="relative inline-block">
      {error && (
        <div className="p-4 text-xs text-destructive">
          {t("study.pdf.error")}: {error}
        </div>
      )}
      {loading && !error && (
        <div className="p-4 text-xs text-muted-foreground">
          {t("study.pdf.loading")}
        </div>
      )}
      <canvas ref={canvasRef} data-pdf-canvas />
      {numPages > 0 && (
        <div className="absolute bottom-2 right-2 z-10 flex items-center gap-2 rounded bg-background/80 px-2 py-1 text-xs shadow">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, page - 1))}
            disabled={page <= 1}
            className="rounded px-1 hover:bg-muted disabled:opacity-40"
          >
            ‹
          </button>
          <span>
            {page} / {numPages}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(numPages, page + 1))}
            disabled={page >= numPages}
            className="rounded px-1 hover:bg-muted disabled:opacity-40"
          >
            ›
          </button>
        </div>
      )}
    </div>
  )
}

export default PdfViewer
