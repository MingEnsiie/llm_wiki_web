import { describe, it, expect } from "vitest"
import type { MasteryRow } from "@/types/study"
import {
  formatRelative,
  renderMasterySection,
  mergeMasteryFile,
  MASTERY_START,
  MASTERY_END,
} from "./render-md"

const NOW = 10 * 24 * 3600 * 1000

function row(p: Partial<MasteryRow> & { conceptLabel: string }): MasteryRow {
  return {
    conceptPath: `wiki/concepts/${p.conceptLabel}.md`,
    conceptLabel: p.conceptLabel,
    total: p.total ?? 0,
    correct: p.correct ?? 0,
    lastReviewedAt: p.lastReviewedAt,
  }
}

describe("formatRelative", () => {
  it("returns 'never' when no last-reviewed", () => {
    expect(formatRelative(NOW, undefined)).toBe("never")
    expect(formatRelative(NOW, 0)).toBe("never")
  })

  it("formats sub-minute as 'just now'", () => {
    expect(formatRelative(NOW, NOW - 5_000)).toBe("just now")
  })

  it("formats minutes, hours, and days with sing/plur", () => {
    expect(formatRelative(NOW, NOW - 5 * 60_000)).toBe("5 min ago")
    expect(formatRelative(NOW, NOW - 1 * 3600_000)).toBe("1 hour ago")
    expect(formatRelative(NOW, NOW - 2 * 3600_000)).toBe("2 hours ago")
    expect(formatRelative(NOW, NOW - 1 * 86400_000)).toBe("1 day ago")
    expect(formatRelative(NOW, NOW - 3 * 86400_000)).toBe("3 days ago")
  })
})

describe("renderMasterySection", () => {
  it("renders a header + one row per concept as a wikilink", () => {
    const out = renderMasterySection(
      [row({ conceptLabel: "Rope", total: 5, correct: 3, lastReviewedAt: NOW - 2 * 86400_000 })],
      NOW,
    )
    expect(out.split("\n")[0]).toBe("| Concept | Ratio | Last reviewed |")
    expect(out).toContain("| [[Rope]] | 3 / 5 | 2 days ago |")
  })

  it("sorts rows by ratio-wrong DESC, then by stalest, then by label", () => {
    const rows = [
      row({ conceptLabel: "Mastered", total: 4, correct: 4, lastReviewedAt: NOW - 1000 }),
      row({ conceptLabel: "Hard", total: 4, correct: 1, lastReviewedAt: NOW - 1000 }),
      row({ conceptLabel: "Mid-A", total: 4, correct: 2, lastReviewedAt: NOW - 5 * 86400_000 }),
      row({ conceptLabel: "Mid-B", total: 4, correct: 2, lastReviewedAt: NOW - 1 * 86400_000 }),
    ]
    const out = renderMasterySection(rows, NOW)
    const order = out.split("\n").slice(2).map((l) => /\[\[([^\]]+)\]\]/.exec(l)?.[1])
    expect(order).toEqual(["Hard", "Mid-A", "Mid-B", "Mastered"])
  })

  it("breaks ties by label ascending when ratio + last-review identical", () => {
    const rows = [
      row({ conceptLabel: "Beta", total: 2, correct: 1, lastReviewedAt: NOW }),
      row({ conceptLabel: "Alpha", total: 2, correct: 1, lastReviewedAt: NOW }),
    ]
    const out = renderMasterySection(rows, NOW)
    const order = out.split("\n").slice(2).map((l) => /\[\[([^\]]+)\]\]/.exec(l)?.[1])
    expect(order).toEqual(["Alpha", "Beta"])
  })

  it("treats unseen concepts (total=0) as max ratio-wrong", () => {
    const rows = [
      row({ conceptLabel: "Done", total: 4, correct: 4, lastReviewedAt: NOW }),
      row({ conceptLabel: "New" }),
    ]
    const out = renderMasterySection(rows, NOW)
    const order = out.split("\n").slice(2).map((l) => /\[\[([^\]]+)\]\]/.exec(l)?.[1])
    expect(order[0]).toBe("New")
  })
})

describe("mergeMasteryFile", () => {
  it("creates a fresh block when the file is absent", () => {
    const out = mergeMasteryFile(null, "TABLE")
    expect(out).toBe(`${MASTERY_START}\nTABLE\n${MASTERY_END}\n`)
  })

  it("appends a block to a file with no sentinels (preserving prior content)", () => {
    const existing = "# Mastery\n\nSome notes.\n"
    const out = mergeMasteryFile(existing, "TABLE")
    expect(out.startsWith(existing)).toBe(true)
    expect(out).toContain(`${MASTERY_START}\nTABLE\n${MASTERY_END}`)
  })

  it("replaces only the block between sentinels, preserving above & below content", () => {
    const existing =
      "# Title\n" +
      "user-notes-above\n" +
      `${MASTERY_START}\nOLD\n${MASTERY_END}\n` +
      "user-notes-below\n"
    const out = mergeMasteryFile(existing, "NEW")
    expect(out).toContain("user-notes-above")
    expect(out).toContain("user-notes-below")
    expect(out).toContain(`${MASTERY_START}\nNEW\n${MASTERY_END}`)
    expect(out).not.toContain("OLD")
  })

  it("round-trips: merge then merge again produces the same file", () => {
    const a = mergeMasteryFile(null, "BODY1")
    const b = mergeMasteryFile(a, "BODY1")
    expect(b).toBe(a)
  })
})
