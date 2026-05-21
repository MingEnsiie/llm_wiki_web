import type { Annotation } from "@/types/study"
import { onAnnotationCreated } from "@/stores/annotation-store"
import { useWikiStore } from "@/stores/wiki-store"
import { searchByEmbedding } from "@/lib/embedding"
import { enrichWithWikilinks } from "@/lib/enrich-wikilinks"
import { classifyAnnotation } from "./classify"
import { appendToUserMd, type UserMdSection } from "@/lib/user-md/append"

export interface AnnotationPipelineOpts {
  wikiRoot: string
}

interface MetaShape {
  text?: string
  tag?: "important" | "wrong"
}

function getMeta(a: Annotation): MetaShape {
  return (a as Annotation & { meta?: MetaShape }).meta ?? {}
}

function pickSection(meta: MetaShape, a: Annotation, rationale: string): UserMdSection {
  const tag = meta.tag ?? (a.kind === "important" || a.kind === "wrong" ? a.kind : undefined)
  if (tag === "wrong") return "Confusions"
  if (tag === "important") return "Goals"
  const r = rationale.toLowerCase()
  if (r.includes("confus") || r.includes("don't understand")) return "Confusions"
  return "Preferences"
}

export function startAnnotationPipeline(
  opts: AnnotationPipelineOpts,
): () => void {
  return onAnnotationCreated(async (a: Annotation) => {
    try {
      const meta = getMeta(a)
      const query = meta.text ?? a.note ?? a.selection?.text ?? ""
      if (!query) return

      const state = useWikiStore.getState()
      const projectPath = state.project?.path ?? opts.wikiRoot

      let neighbours: { path: string; snippet: string }[] = []
      try {
        const hits = await searchByEmbedding(
          projectPath,
          query,
          state.embeddingConfig,
          5,
        )
        neighbours = hits.map((h) => ({
          path: h.id,
          snippet: h.matchedChunks?.[0]?.text ?? "",
        }))
      } catch (err) {
        console.warn("[annotation pipeline] vector search failed", err)
      }

      const verdict = await classifyAnnotation(a, neighbours)

      if (verdict.kind === "objective" && verdict.conceptRefs.length > 0) {
        for (const ref of verdict.conceptRefs) {
          try {
            await enrichWithWikilinks(projectPath, ref, state.llmConfig)
          } catch (err) {
            console.warn("[annotation pipeline] enrichment failed", ref, err)
          }
        }
      } else {
        const section = pickSection(meta, a, verdict.rationale)
        try {
          await appendToUserMd(opts.wikiRoot, section, query)
        } catch (err) {
          console.warn("[annotation pipeline] appendToUserMd failed", err)
        }
      }
    } catch (err) {
      console.warn("[annotation pipeline] handler error", err)
    }
  })
}
