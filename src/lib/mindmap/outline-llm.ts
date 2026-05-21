import { streamChat } from "@/lib/llm-client"
import type { LlmConfig } from "@/stores/wiki-store"
import { buildLanguageDirective } from "@/lib/output-language"

export interface NeighbourSummary {
  /** Project-absolute path of the neighbour concept. */
  path: string
  /** Display label (filename without .md, or the wikilink target). */
  label: string
  /** Short snippet of the neighbour's body (~200 chars). */
  snippet: string
}

export interface GenerateOutlineParams {
  llmConfig: LlmConfig
  /** Concept name (used for the root `# Heading`). */
  conceptName: string
  /** Concept body markdown (excluding frontmatter). */
  conceptBody: string
  /** 1-hop neighbours via `[[wikilinks]]`. */
  neighbours: NeighbourSummary[]
  /**
   * Allowlist of valid wikilink targets (label form, e.g. filename
   * without .md). Any `[[X]]` whose X isn't in this set is replaced
   * with plain text in the post-processed outline.
   */
  wikilinkAllowlist?: Set<string>
  signal?: AbortSignal
}

function buildPrompt(params: GenerateOutlineParams): string {
  const { conceptName, conceptBody, neighbours } = params
  const neighbourBlock = neighbours.length === 0
    ? "(none)"
    : neighbours.map((n) => `- [[${n.label}]] — ${n.snippet}`).join("\n")
  return [
    "You are a study coach building a NotebookLM-style mindmap outline.",
    "",
    buildLanguageDirective(conceptBody || conceptName),
    "",
    "## Concept",
    `Title: ${conceptName}`,
    "",
    "## Concept body",
    conceptBody.trim() || "(empty)",
    "",
    "## Linked neighbour concepts (1-hop wiki links)",
    neighbourBlock,
    "",
    "## Task",
    "Produce a Markdown bullet outline that captures the key sub-topics, dependencies, and follow-ups of the concept.",
    "",
    "## STRICT output rules",
    `- Begin with EXACTLY one top-level heading: \`# ${conceptName}\``,
    "- Use only nested `-` bullets (no numbered lists, no other headings).",
    "- Maximum nesting depth is 4 levels of bullets.",
    "- Leaf bullets MAY reference a neighbour concept using Obsidian wikilink syntax `[[Neighbour Label]]`. Only use labels listed above; do NOT invent new ones.",
    "- Do NOT wrap your answer in code fences.",
    "- Do NOT add any prose before or after the outline.",
  ].join("\n")
}

const FENCE_RE = /^```[a-zA-Z]*\s*\n([\s\S]*?)\n```\s*$/

/**
 * Clean up the raw model output:
 *   - strip surrounding markdown code fences
 *   - drop any non-bullet preamble before the first heading/bullet
 *   - collapse runs of blank lines
 *   - ensure the outline starts with `# <conceptName>`
 *   - rewrite `[[X]]` whose X is not in the allowlist to plain text
 */
export function postProcessOutline(
  raw: string,
  conceptName: string,
  allowlist?: Set<string>,
): string {
  let text = raw.trim()

  const fenceMatch = text.match(FENCE_RE)
  if (fenceMatch) text = fenceMatch[1].trim()

  // Drop preamble lines until we hit a heading or a bullet.
  const lines = text.split(/\r?\n/)
  let firstIdx = 0
  while (firstIdx < lines.length) {
    const l = lines[firstIdx].trimStart()
    if (l.startsWith("# ") || l.startsWith("- ") || l.startsWith("* ")) break
    firstIdx++
  }
  let body = lines.slice(firstIdx).join("\n")

  // Normalise `*` bullets to `-` so the cache is uniform.
  body = body.replace(/^(\s*)\*(\s)/gm, "$1-$2")

  // Collapse 3+ blank lines into a single blank line.
  body = body.replace(/\n{3,}/g, "\n\n").trim()

  // Ensure top-level heading.
  if (!/^#\s/.test(body)) {
    body = `# ${conceptName}\n\n${body}`
  } else {
    // If the heading exists but doesn't match the concept, leave it
    // alone — the model may have a better phrasing in the user's
    // requested language.
  }

  if (allowlist) {
    body = body.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g, (_m, target: string, alias?: string) => {
      const t = target.trim()
      const display = (alias?.trim() || t)
      return allowlist.has(t) ? `[[${t}${alias?.trim() ? `|${alias.trim()}` : ""}]]` : display
    })
  }

  return body
}

export async function generateOutline(params: GenerateOutlineParams): Promise<string> {
  const prompt = buildPrompt(params)
  let result = ""
  await streamChat(
    params.llmConfig,
    [{ role: "user", content: prompt }],
    {
      onToken: (token) => { result += token },
      onDone: () => {},
      onError: (err) => { throw err },
    },
    params.signal,
  )
  return postProcessOutline(result, params.conceptName, params.wikilinkAllowlist)
}

