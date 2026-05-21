import { streamChat } from "@/lib/llm-client"
import { useWikiStore } from "@/stores/wiki-store"
import type { Annotation } from "@/types/study"

export interface AnnotationMeta {
  text?: string
  tag?: "important" | "wrong"
}

export interface ClassifyNeighbour {
  path: string
  snippet: string
}

export interface ClassifyResult {
  kind: "objective" | "subjective"
  rationale: string
  conceptRefs: string[]
}

function getMeta(a: Annotation): AnnotationMeta {
  return (a as Annotation & { meta?: AnnotationMeta }).meta ?? {}
}

function stripJsonFences(s: string): string {
  const t = s.trim()
  const fenced = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/)
  return fenced ? fenced[1].trim() : t
}

function fallback(reason: string): ClassifyResult {
  return { kind: "subjective", rationale: reason, conceptRefs: [] }
}

export async function classifyAnnotation(
  a: Annotation,
  neighbours: ClassifyNeighbour[],
): Promise<ClassifyResult> {
  const meta = getMeta(a)
  const text = meta.text ?? a.note ?? a.selection?.text ?? ""
  const tag =
    meta.tag ??
    (a.kind === "important" || a.kind === "wrong" ? a.kind : undefined)
  const llmConfig = useWikiStore.getState().llmConfig

  const candidates =
    neighbours.length === 0
      ? "(no candidate concepts)"
      : neighbours
          .map(
            (n, i) =>
              `[${i + 1}] ${n.path}\n    ${n.snippet.replace(/\s+/g, " ").slice(0, 280)}`,
          )
          .join("\n")

  const prompt = [
    "You classify a user's annotation on a study source.",
    "Decide whether it expresses an OBJECTIVE factual gap/correction (which should trigger wiki concept enrichment) or a SUBJECTIVE personal reaction/preference/confusion (which should be appended to USER.md).",
    "",
    "## Annotation",
    `Source: ${a.sourcePath}`,
    tag ? `Tag: ${tag}` : "",
    `Text: ${text || "(empty)"}`,
    "",
    "## Candidate concepts (from vector search)",
    candidates,
    "",
    "## Output",
    "Return ONLY a JSON object with this shape (no commentary):",
    `{"kind":"objective"|"subjective","rationale":"<short reason>","conceptRefs":["<path from candidates>", ...]}`,
    "Rules:",
    "- objective: factual gap, correction, or request for definition/explanation about external knowledge.",
    "- subjective: personal feelings, preferences, confusion, study goals, opinions.",
    "- conceptRefs: only include paths that appear in the Candidate concepts list above. Empty for subjective.",
  ]
    .filter(Boolean)
    .join("\n")

  let raw = ""
  try {
    await streamChat(
      llmConfig,
      [{ role: "user", content: prompt }],
      {
        onToken: (tok) => {
          raw += tok
        },
        onDone: () => {},
        onError: () => {},
      },
    )
  } catch {
    return fallback("parse-failure")
  }

  const allowed = new Set(neighbours.map((n) => n.path))
  try {
    const parsed = JSON.parse(stripJsonFences(raw)) as {
      kind?: unknown
      rationale?: unknown
      conceptRefs?: unknown
    }
    const kind: "objective" | "subjective" =
      parsed.kind === "objective" ? "objective" : "subjective"
    const rationale =
      typeof parsed.rationale === "string" ? parsed.rationale : ""
    const refsRaw = Array.isArray(parsed.conceptRefs) ? parsed.conceptRefs : []
    const conceptRefs = refsRaw.filter(
      (r): r is string => typeof r === "string" && allowed.has(r),
    )
    return { kind, rationale, conceptRefs }
  } catch {
    return fallback("parse-failure")
  }
}
