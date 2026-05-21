import { useState, useEffect } from "react"
import { useTranslation } from "react-i18next"
import { useFlashcardStore } from "@/stores/flashcard-store"

export function FlashcardStudy() {
  const { t } = useTranslation()
  const session = useFlashcardStore((s) => s.activeSession)
  const recordRating = useFlashcardStore((s) => s.recordRating)
  const endSession = useFlashcardStore((s) => s.endSession)

  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    setRevealed(false)
  }, [session?.current?.id])

  if (!session) return null

  const { current, finishedIds } = session

  if (!current) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-sm">
        <div className="text-base">
          {t("flashcards.sessionDone")} ({finishedIds.length})
        </div>
        <button
          type="button"
          className="rounded border border-border bg-background px-3 py-1 text-xs hover:bg-muted"
          onClick={endSession}
        >
          {t("flashcards.endSession")}
        </button>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span className="text-xs text-muted-foreground">
          {finishedIds.length + 1} / {finishedIds.length + 1 + session.queue.length - 1}
        </span>
        <div className="flex-1" />
        <button
          type="button"
          className="rounded border border-border bg-background px-2 py-1 text-xs hover:bg-muted"
          onClick={endSession}
        >
          {t("flashcards.endSession")}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6">
        <div className="w-full max-w-xl rounded border border-border bg-background p-6 text-base">
          <div className="font-medium whitespace-pre-wrap">{current.front}</div>
          {revealed && (
            <>
              <hr className="my-4 border-border" />
              <div className="whitespace-pre-wrap text-muted-foreground">{current.back}</div>
            </>
          )}
        </div>
        {!revealed ? (
          <button
            type="button"
            className="rounded border border-border bg-background px-3 py-1 text-sm hover:bg-muted"
            onClick={() => setRevealed(true)}
          >
            {t("flashcards.reveal")}
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded border border-emerald-600 bg-emerald-50 px-3 py-1 text-sm text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-200"
              onClick={() => void recordRating(true)}
            >
              {t("flashcards.mastered")}
            </button>
            <button
              type="button"
              className="rounded border border-amber-600 bg-amber-50 px-3 py-1 text-sm text-amber-900 hover:bg-amber-100 dark:bg-amber-900/20 dark:text-amber-200"
              onClick={() => void recordRating(false)}
            >
              {t("flashcards.notYet")}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default FlashcardStudy
