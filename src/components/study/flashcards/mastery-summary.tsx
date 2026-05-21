import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { useFlashcardStore } from "@/stores/flashcard-store"
import { usePageStore } from "@/stores/page-store"
import { dueOrder } from "@/lib/flashcards/scheduling"
import type { Flashcard } from "@/types/study"

function fileLabel(p: string): string {
  return (p.split("/").pop() ?? p).replace(/\.md$/, "")
}

export function MasterySummary() {
  const { t } = useTranslation()
  const decks = useFlashcardStore((s) => s.decks)
  const setActiveConcept = usePageStore((s) => s.setActiveConcept)

  const top = useMemo(() => {
    const all: Array<{ card: Flashcard; conceptPath: string }> = []
    for (const [conceptPath, cards] of Object.entries(decks)) {
      for (const card of cards) all.push({ card, conceptPath })
    }
    const ordered = dueOrder(
      all.map((x) => x.card),
      Date.now(),
    )
    const conceptPriority = new Map<string, number>()
    for (let i = 0; i < ordered.length; i++) {
      const card = ordered[i]
      const owner = all.find((x) => x.card.id === card.id)
      if (!owner) continue
      if (!conceptPriority.has(owner.conceptPath)) {
        conceptPriority.set(owner.conceptPath, i)
      }
    }
    return [...conceptPriority.entries()]
      .sort((a, b) => a[1] - b[1])
      .slice(0, 8)
      .map(([conceptPath]) => conceptPath)
  }, [decks])

  return (
    <div className="flex h-full w-full flex-col">
      <div className="border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground">
        {t("mastery.title")}
      </div>
      <div className="flex-1 overflow-auto p-2">
        {top.length === 0 ? (
          <div className="text-xs text-muted-foreground">{t("mastery.empty")}</div>
        ) : (
          <ul className="space-y-1">
            {top.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  className="w-full truncate rounded px-2 py-1 text-left text-xs hover:bg-muted"
                  onClick={() => setActiveConcept(p)}
                >
                  {fileLabel(p)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export default MasterySummary
