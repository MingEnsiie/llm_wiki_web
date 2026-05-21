import type { MasteryRow } from "@/types/study"

export const MASTERY_START = "<!-- LLM-WIKI:MASTERY START -->"
export const MASTERY_END = "<!-- LLM-WIKI:MASTERY END -->"

const MIN_MS = 60 * 1000
const HOUR_MS = 60 * MIN_MS
const DAY_MS = 24 * HOUR_MS

/** Pure relative-time formatter. */
export function formatRelative(now: number, then?: number): string {
  if (!then || then <= 0) return "never"
  const delta = Math.max(0, now - then)
  if (delta < MIN_MS) return "just now"
  if (delta < HOUR_MS) {
    const m = Math.floor(delta / MIN_MS)
    return `${m} min ago`
  }
  if (delta < DAY_MS) {
    const h = Math.floor(delta / HOUR_MS)
    return `${h} hour${h === 1 ? "" : "s"} ago`
  }
  const d = Math.floor(delta / DAY_MS)
  return `${d} day${d === 1 ? "" : "s"} ago`
}

function ratioWrong(row: MasteryRow): number {
  if (row.total === 0) return 1
  return 1 - row.correct / row.total
}

/** Body BETWEEN the sentinels. Caller wraps with the sentinel block. */
export function renderMasterySection(rows: MasteryRow[], now: number): string {
  const sorted = rows.slice().sort((a, b) => {
    const ra = ratioWrong(a)
    const rb = ratioWrong(b)
    if (rb !== ra) return rb - ra
    const la = a.lastReviewedAt ?? 0
    const lb = b.lastReviewedAt ?? 0
    if (la !== lb) return la - lb
    return a.conceptLabel.localeCompare(b.conceptLabel)
  })

  const lines = [
    "| Concept | Ratio | Last reviewed |",
    "| --- | --- | --- |",
  ]
  for (const r of sorted) {
    const ratio = `${r.correct} / ${r.total}`
    lines.push(`| [[${r.conceptLabel}]] | ${ratio} | ${formatRelative(now, r.lastReviewedAt)} |`)
  }
  return lines.join("\n")
}

/**
 * Replace (or append) the fenced mastery block in an existing MASTERY.md.
 * Sentinels themselves are added/preserved here; `body` should NOT include
 * them.
 */
export function mergeMasteryFile(
  existingFileContent: string | null,
  body: string,
): string {
  const block = `${MASTERY_START}\n${body}\n${MASTERY_END}`
  if (!existingFileContent) return block + "\n"

  const startIdx = existingFileContent.indexOf(MASTERY_START)
  const endIdx = existingFileContent.indexOf(MASTERY_END)
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    const trailing = existingFileContent.endsWith("\n") ? "" : "\n"
    return `${existingFileContent}${trailing}\n${block}\n`
  }

  const before = existingFileContent.slice(0, startIdx)
  const after = existingFileContent.slice(endIdx + MASTERY_END.length)
  return `${before}${block}${after}`
}
