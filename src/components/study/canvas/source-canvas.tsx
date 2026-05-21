import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Group, Panel, Separator } from "react-resizable-panels"
import { usePageStore } from "@/stores/page-store"
import { useAnnotationStore } from "@/stores/annotation-store"
import { sourceHash } from "@/lib/annotation/persistence"
import { pickTextInBBox } from "@/lib/annotation/pdf-text-pick"
import type { Annotation } from "@/types/study"
import { ConceptReader } from "./concept-reader"
import { InkOverlay } from "./ink-overlay"
import type { ToolMode } from "./ink-overlay"
import { AnnotationToolbar } from "./annotation-toolbar"
import { AnnotationList } from "./annotation-list"
import ImportButtons from "./import-buttons"

const PdfViewer = lazy(() => import("./pdf-viewer"))

export function SourceCanvas() {
  const { t } = useTranslation()
  const sourcePath = usePageStore((s) => s.activeSourcePath)
  const conceptPath = usePageStore((s) => s.activeConceptPath)
  const byHash = useAnnotationStore((s) => s.byHash)
  const loadFor = useAnnotationStore((s) => s.loadFor)
  const addAnn = useAnnotationStore((s) => s.add)
  const removeAnn = useAnnotationStore((s) => s.remove)

  const [page, setPage] = useState(1)
  const [mode, setMode] = useState<ToolMode>("pen")
  const [hash, setHash] = useState<string | null>(null)
  const [vp, setVp] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  })
  const pdfRef = useRef<import("pdfjs-dist").PDFDocumentProxy | null>(null)

  useEffect(() => {
    if (!sourcePath) {
      setHash(null)
      return
    }
    sourceHash(sourcePath).then(setHash)
    loadFor(sourcePath).catch(() => {})
  }, [sourcePath, loadFor])

  const annotations = hash ? byHash[hash] ?? [] : []

  const onPickText = useCallback(
    async (bbox: [number, number, number, number]) => {
      if (!pdfRef.current) return undefined
      try {
        return await pickTextInBBox(pdfRef.current, page, bbox)
      } catch {
        return undefined
      }
    },
    [page],
  )

  const onCommit = useCallback(
    (ann: Annotation) => {
      addAnn(ann).catch(() => {})
    },
    [addAnn],
  )

  const onErase = useCallback(
    (id: string) => {
      if (!sourcePath) return
      removeAnn(id, sourcePath).catch(() => {})
    },
    [removeAnn, sourcePath],
  )

  const onSelectAnn = useCallback((ann: Annotation) => {
    if (ann.page !== undefined) setPage(ann.page)
  }, [])

  if (!sourcePath) {
    return (
      <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
        {t("study.empty.noSource")}
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col">
      <AnnotationToolbar
        mode={mode}
        onModeChange={setMode}
        onClearStrokes={() => {
          // strokes are flushed on quiescence; nothing pending here.
        }}
        slot={<ImportButtons sourcePath={sourcePath} />}
      />
      <Group orientation="horizontal" className="flex h-full min-h-0 w-full">
        <Panel id="concept" defaultSize="30%" minSize="15%">
          <div className="h-full w-full border-r border-border">
            <ConceptReader conceptPath={conceptPath} />
          </div>
        </Panel>
        <Separator />
        <Panel id="pdf" defaultSize="50%" minSize="25%">
          <div className="relative h-full w-full overflow-auto bg-muted/20 p-4">
            <div className="relative inline-block">
              <Suspense
                fallback={
                  <div className="p-4 text-xs text-muted-foreground">
                    {t("study.pdf.loading")}
                  </div>
                }
              >
                <PdfViewer
                  sourcePath={sourcePath}
                  page={page}
                  onPageChange={setPage}
                  onReady={({ pdf }) => {
                    pdfRef.current = pdf
                  }}
                  onViewportChange={setVp}
                />
              </Suspense>
              {vp.width > 0 && (
                <InkOverlay
                  width={vp.width}
                  height={vp.height}
                  page={page}
                  sourcePath={sourcePath}
                  mode={mode}
                  existingAnnotations={annotations}
                  onCommit={onCommit}
                  onErase={onErase}
                  onPickText={onPickText}
                />
              )}
            </div>
          </div>
        </Panel>
        <Separator />
        <Panel id="list" defaultSize="20%" minSize="12%">
          <div className="h-full w-full border-l border-border">
            <AnnotationList
              annotations={annotations}
              onSelect={onSelectAnn}
              onDelete={onErase}
            />
          </div>
        </Panel>
      </Group>
    </div>
  )
}
