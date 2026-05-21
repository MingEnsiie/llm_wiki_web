import { Component, lazy, Suspense } from "react"
import type { ComponentType, ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { usePageStore } from "@/stores/page-store"
import { StudyTabs } from "./study-tabs"
import { SourceCanvas } from "./canvas/source-canvas"
import { PipelineBootstrap } from "./pipeline-bootstrap"

const MindmapTab = lazy(() =>
  import("@/components/study/mindmap/mindmap-view")
    .then((m) => ({ default: m.default as ComponentType }))
    .catch(() => ({ default: ComingSoon })),
)
const FlashcardsTab = lazy(() =>
  import("@/components/study/flashcards/flashcard-deck-view")
    .then((m) => ({ default: m.default as ComponentType }))
    .catch(() => ({ default: ComingSoon })),
)

function ComingSoon() {
  return <ComingSoonFallback />
}

function ComingSoonFallback() {
  const { t } = useTranslation()
  return (
    <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
      {t("study.comingSoon")}
    </div>
  )
}

interface BoundaryState {
  hasError: boolean
}
class LazyBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  render() {
    if (this.state.hasError) return <ComingSoon />
    return this.props.children
  }
}

export function StudyPage() {
  const { t } = useTranslation()
  const tab = usePageStore((s) => s.studyTab)
  const setStudyTab = usePageStore((s) => s.setStudyTab)

  return (
    <div className="flex h-full w-full flex-col">
      <PipelineBootstrap />
      <StudyTabs active={tab} onChange={setStudyTab} />
      <div className="flex min-h-0 flex-1">
        {tab === "canvas" && <SourceCanvas />}
        {tab === "mindmap" && (
          <LazyBoundary>
            <Suspense
              fallback={
                <div className="p-4 text-xs text-muted-foreground">
                  {t("study.loading")}
                </div>
              }
            >
              <MindmapTab />
            </Suspense>
          </LazyBoundary>
        )}
        {tab === "flashcards" && (
          <LazyBoundary>
            <Suspense
              fallback={
                <div className="p-4 text-xs text-muted-foreground">
                  {t("study.loading")}
                </div>
              }
            >
              <FlashcardsTab />
            </Suspense>
          </LazyBoundary>
        )}
      </div>
    </div>
  )
}
