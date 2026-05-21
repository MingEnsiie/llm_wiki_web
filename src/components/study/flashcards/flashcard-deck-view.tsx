import { useEffect, useState, useCallback } from "react"
import { useTranslation } from "react-i18next"
import { usePageStore } from "@/stores/page-store"
import { useWikiStore } from "@/stores/wiki-store"
import { useFlashcardStore } from "@/stores/flashcard-store"
import { readFile } from "@/commands/fs"
import { generateFlashcards } from "@/lib/flashcards/generate"
import type { Flashcard } from "@/types/study"
import { FlashcardStudy } from "./flashcard-study"
import { MasterySummary } from "./mastery-summary"

interface CardEditorState {
  id: string
  front: string
  back: string
}

function fileLabel(p: string): string {
  return (p.split("/").pop() ?? p).replace(/\.md$/, "")
}

export function FlashcardDeckView() {
  const { t } = useTranslation()
  const conceptPath = usePageStore((s) => s.activeConceptPath)
  const projectPath = useWikiStore((s) => s.project?.path ?? null)
  const llmConfig = useWikiStore((s) => s.llmConfig)

  const decks = useFlashcardStore((s) => s.decks)
  const activeSession = useFlashcardStore((s) => s.activeSession)
  const loadDeckAction = useFlashcardStore((s) => s.loadDeck)
  const appendCards = useFlashcardStore((s) => s.appendCards)
  const deleteCard = useFlashcardStore((s) => s.deleteCard)
  const editCard = useFlashcardStore((s) => s.editCard)
  const startSession = useFlashcardStore((s) => s.startSession)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<CardEditorState | null>(null)

  useEffect(() => {
    if (conceptPath) void loadDeckAction(conceptPath)
  }, [conceptPath, loadDeckAction])

  const cards: Flashcard[] = conceptPath ? decks[conceptPath] ?? [] : []

  const handleGenerate = useCallback(async () => {
    if (!conceptPath || !projectPath) return
    setBusy(true)
    setError(null)
    try {
      const raw = await readFile(conceptPath)
      const newCards = await generateFlashcards({
        llmConfig,
        conceptPath,
        conceptBody: raw,
        projectPath,
      })
      if (newCards.length === 0) {
        setError(t("flashcards.noCardsProduced"))
      } else {
        await appendCards(conceptPath, newCards)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [conceptPath, projectPath, llmConfig, appendCards, t])

  if (!conceptPath) {
    return (
      <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
        {t("study.empty.noConcept")}
      </div>
    )
  }

  if (activeSession && activeSession.conceptPath === conceptPath) {
    return <FlashcardStudy />
  }

  return (
    <div className="flex h-full w-full">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <span className="text-sm font-medium">{fileLabel(conceptPath)}</span>
          <span className="text-xs text-muted-foreground">
            {t("flashcards.count", { count: cards.length })}
          </span>
          <div className="flex-1" />
          <button
            type="button"
            className="rounded border border-border bg-background px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
            onClick={() => void handleGenerate()}
            disabled={busy}
          >
            {cards.length > 0 ? t("flashcards.regenerate") : t("flashcards.generate")}
          </button>
          <button
            type="button"
            className="rounded border border-border bg-background px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
            onClick={() => startSession(conceptPath)}
            disabled={cards.length === 0 || busy}
          >
            {t("flashcards.startSession")}
          </button>
        </div>
        {error && (
          <div className="border-b border-border px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-auto p-3">
          {cards.length === 0 ? (
            <div className="text-sm text-muted-foreground">{t("flashcards.empty")}</div>
          ) : (
            <ul className="space-y-2">
              {cards.map((card) => (
                <li
                  key={card.id}
                  className="rounded border border-border bg-background p-2 text-sm"
                >
                  {editing?.id === card.id ? (
                    <div className="space-y-2">
                      <div>
                        <div className="text-xs text-muted-foreground">
                          {t("flashcards.front")}
                        </div>
                        <textarea
                          value={editing.front}
                          onChange={(e) =>
                            setEditing({ ...editing, front: e.target.value })
                          }
                          className="w-full rounded border border-border bg-background p-1 font-mono text-xs"
                          rows={2}
                        />
                      </div>
                      <div>
                        <div className="text-xs text-muted-foreground">
                          {t("flashcards.back")}
                        </div>
                        <textarea
                          value={editing.back}
                          onChange={(e) =>
                            setEditing({ ...editing, back: e.target.value })
                          }
                          className="w-full rounded border border-border bg-background p-1 font-mono text-xs"
                          rows={2}
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="rounded border border-border bg-background px-2 py-1 text-xs hover:bg-muted"
                          onClick={() => {
                            void editCard(conceptPath, card.id, {
                              front: editing.front,
                              back: editing.back,
                            })
                            setEditing(null)
                          }}
                        >
                          {t("flashcards.save")}
                        </button>
                        <button
                          type="button"
                          className="rounded border border-border bg-background px-2 py-1 text-xs hover:bg-muted"
                          onClick={() => setEditing(null)}
                        >
                          {t("flashcards.cancelEdit")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="font-medium">{card.front}</div>
                      <div className="mt-1 text-muted-foreground">{card.back}</div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                        <span>
                          {card.correct}/{card.total}
                        </span>
                        <div className="flex-1" />
                        <button
                          type="button"
                          className="hover:text-foreground"
                          onClick={() =>
                            setEditing({
                              id: card.id,
                              front: card.front,
                              back: card.back,
                            })
                          }
                        >
                          {t("flashcards.edit")}
                        </button>
                        <button
                          type="button"
                          className="hover:text-destructive"
                          onClick={() => void deleteCard(conceptPath, card.id)}
                        >
                          {t("flashcards.delete")}
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="w-64 shrink-0 border-l border-border">
        <MasterySummary />
      </div>
    </div>
  )
}

export default FlashcardDeckView
