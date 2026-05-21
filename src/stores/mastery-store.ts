import { create } from "zustand"
import { readFile, writeFile, fileExists } from "@/commands/fs"
import { useWikiStore } from "@/stores/wiki-store"
import { loadAllDecks } from "@/lib/flashcards/persistence"
import { mergeMasteryFile, renderMasterySection } from "@/lib/mastery/render-md"
import type { Flashcard, MasteryRow } from "@/types/study"

interface MasteryState {
  rows: MasteryRow[]
  lastWrittenAt: number | null
  recompute: () => Promise<void>
}

function projectPath(): string | null {
  const p = useWikiStore.getState().project
  return p ? p.path : null
}

function fileLabel(absPath: string): string {
  const name = absPath.split("/").pop() ?? absPath
  return name.replace(/\.md$/, "")
}

function relPath(projectPath: string, abs: string): string {
  const root = projectPath.replace(/\/+$/, "")
  if (abs.startsWith(root + "/")) return abs.slice(root.length + 1)
  return abs
}

function buildRows(
  projectPath: string,
  decks: Record<string, Flashcard[]>,
): MasteryRow[] {
  const rows: MasteryRow[] = []
  for (const [conceptPath, cards] of Object.entries(decks)) {
    let total = 0
    let correct = 0
    let lastReviewedAt: number | undefined
    for (const c of cards) {
      total += c.total
      correct += c.correct
      if (c.lastReviewedAt && (!lastReviewedAt || c.lastReviewedAt > lastReviewedAt)) {
        lastReviewedAt = c.lastReviewedAt
      }
    }
    rows.push({
      conceptPath: relPath(projectPath, conceptPath),
      conceptLabel: fileLabel(conceptPath),
      total,
      correct,
      lastReviewedAt,
    })
  }
  return rows
}

let pending: Promise<void> | null = null
let scheduled: ReturnType<typeof setTimeout> | null = null

async function writeMastery(projectPath: string, rows: MasteryRow[]): Promise<void> {
  const body = renderMasterySection(rows, Date.now())
  const masteryPath = `${projectPath.replace(/\/+$/, "")}/wiki/MASTERY.md`
  let existing: string | null = null
  try {
    if (await fileExists(masteryPath)) existing = await readFile(masteryPath)
  } catch {
    existing = null
  }
  const next = mergeMasteryFile(existing, body)
  await writeFile(masteryPath, next)
}

export const useMasteryStore = create<MasteryState>((set) => ({
  rows: [],
  lastWrittenAt: null,

  recompute: async () => {
    const pp = projectPath()
    if (!pp) {
      set({ rows: [] })
      return
    }
    const decks = await loadAllDecks(pp)
    const rows = buildRows(pp, decks)
    set({ rows })

    // Debounce file writes by 500 ms.
    if (scheduled) clearTimeout(scheduled)
    scheduled = setTimeout(() => {
      scheduled = null
      pending = writeMastery(pp, rows)
        .then(() => {
          set({ lastWrittenAt: Date.now() })
        })
        .catch((e) => {
          console.warn("[mastery] write failed", e)
        })
        .finally(() => {
          pending = null
        })
    }, 500)
    void pending
  },
}))
