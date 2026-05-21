import { streamChat } from "@/lib/llm-client"
import type { LlmConfig } from "@/stores/wiki-store"
import { buildLanguageDirective } from "@/lib/output-language"
import { parseFrontmatter } from "@/lib/frontmatter"
import type { Flashcard, FlashcardType } from "@/types/study"

export interface GenerateFlashcardsParams {
  llmConfig: LlmConfig
  conceptPath: string
  /** Full concept file body (may include frontmatter). */
  conceptBody: string
  /** Project root, used only for traceability — not strictly required. */
  projectPath?: string
  /** Target card count (the LLM is asked for 5..15). */
  count?: number
  signal?: AbortSignal
}

interface RawCard {
  type?: string
  front?: string
  back?: string
}

const FENCE_RE = /```(?:json)?\s*([\s\S]*?)\s*```/i

function extractJsonArray(text: string): unknown {
  const trimmed = text.trim()
  // Try fenced first.
  const fence = trimmed.match(FENCE_RE)
  const candidates: string[] = []
  if (fence) candidates.push(fence[1].trim())
  candidates.push(trimmed)
  // Also a substring from the first '[' to the last ']'.
  const first = trimmed.indexOf("[")
  const last = trimmed.lastIndexOf("]")
  if (first !== -1 && last > first) candidates.push(trimmed.slice(first, last + 1))

  for (const c of candidates) {
    try {
      return JSON.parse(c)
    } catch {
      // try next
    }
  }
  return null
}

function buildPrompt(params: GenerateFlashcardsParams, body: string): string {
  const target = params.count ?? 8
  const lo = Math.max(5, Math.min(target - 2, 5))
  const hi = Math.min(15, Math.max(target + 2, 10))
  return [
    "You are an expert tutor producing study flashcards from a wiki concept.",
    "",
    buildLanguageDirective(body || params.conceptPath),
    "",
    "## Concept body",
    body.trim() || "(empty)",
    "",
    "## Task",
    `Produce between ${lo} and ${hi} high-quality flashcards covering the key facts, definitions, and reasoning steps.`,
    "Each card is either:",
    `  - {"type": "qa", "front": "<question>", "back": "<answer>"}`,
    `  - {"type": "cloze", "front": "<sentence with {{c1::hidden}} cloze>", "back": "<full sentence>"}`,
    "",
    "## STRICT output rules",
    "- Output ONLY a JSON array of card objects. No prose, no markdown headings.",
    "- Do NOT wrap the JSON in code fences.",
    "- Each card must have non-empty `front` and `back` strings.",
    "- Use plain Markdown inside `front`/`back`; no HTML.",
  ].join("\n")
}

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `c_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`
}

function isValidType(t: unknown): t is FlashcardType {
  return t === "qa" || t === "cloze"
}

/** Pull `sources:` from frontmatter as a string array. */
function frontmatterSources(rawBody: string): string[] | undefined {
  const fm = parseFrontmatter(rawBody)
  const v = fm.frontmatter?.["sources"]
  if (!v) return undefined
  if (Array.isArray(v)) return v.filter((s) => typeof s === "string" && s.trim().length > 0)
  if (typeof v === "string" && v.trim()) return [v.trim()]
  return undefined
}

export async function generateFlashcards(
  params: GenerateFlashcardsParams,
): Promise<Flashcard[]> {
  const fm = parseFrontmatter(params.conceptBody)
  const body = fm.body
  const prompt = buildPrompt(params, body)

  let result = ""
  await streamChat(
    params.llmConfig,
    [{ role: "user", content: prompt }],
    {
      onToken: (tok) => {
        result += tok
      },
      onDone: () => {},
      onError: (err) => {
        throw err
      },
    },
    params.signal,
  )

  const parsed = extractJsonArray(result)
  if (!Array.isArray(parsed)) return []

  const sourceRefs = frontmatterSources(params.conceptBody)
  const now = Date.now()
  const cards: Flashcard[] = []
  for (const raw of parsed as RawCard[]) {
    if (!raw || typeof raw !== "object") continue
    const type = isValidType(raw.type) ? raw.type : "qa"
    const front = typeof raw.front === "string" ? raw.front.trim() : ""
    const back = typeof raw.back === "string" ? raw.back.trim() : ""
    if (!front || !back) continue
    cards.push({
      id: uuid(),
      conceptPath: params.conceptPath,
      type,
      front,
      back,
      sourceRefs,
      ratings: [],
      total: 0,
      correct: 0,
      createdAt: now,
    })
  }
  return cards
}
