import { useEffect } from "react"
import { useWikiStore } from "@/stores/wiki-store"
import { startAnnotationPipeline } from "@/lib/annotation/pipeline"

export function PipelineBootstrap() {
  const projectPath = useWikiStore((s) => s.project?.path ?? null)
  useEffect(() => {
    if (!projectPath) return
    const wikiRoot = `${projectPath.replace(/\/+$/, "")}/wiki`
    const unsub = startAnnotationPipeline({ wikiRoot })
    return unsub
  }, [projectPath])
  return null
}
