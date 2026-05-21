import { create } from "zustand"
import { useWikiStore } from "@/stores/wiki-store"
import { loadDeck, saveDeck } from "@/lib/flashcards/persistence"
import { dueOrder } from "@/lib/flashcards/scheduling"
import { useMasteryStore } from "@/stores/mastery-store"
import type { Flashcard } from "@/types/study"

interface ActiveSession {
  conceptPath: string
  queue: Flashcard[]
  current: Flashcard | null
  finishedIds: string[]
}

interface FlashcardState {
  decks: Record<string, Flashcard[]>
  activeSession: ActiveSession | null

  loadDeck: (conceptPath: string) => Promise<void>
  setDeck: (conceptPath: string, cards: Flashcard[]) => Promise<void>
  appendCards: (conceptPath: string, cards: Flashcard[]) => Promise<void>
  deleteCard: (conceptPath: string, cardId: string) => Promise<void>
  editCard: (
    conceptPath: string,
    cardId: string,
    patch: Partial<Pick<Flashcard, "front" | "back" | "type">>,
  ) => Promise<void>
  startSession: (conceptPath: string) => void
  recordRating: (mastered: boolean) => Promise<void>
  endSession: () => void
}

function projectPath(): string | null {
  const p = useWikiStore.getState().project
  return p ? p.path : null
}

async function persistDeck(conceptPath: string, cards: Flashcard[]): Promise<void> {
  const pp = projectPath()
  if (!pp) return
  await saveDeck(pp, conceptPath, cards)
}

export const useFlashcardStore = create<FlashcardState>((set, get) => ({
  decks: {},
  activeSession: null,

  loadDeck: async (conceptPath: string) => {
    const pp = projectPath()
    if (!pp) {
      set((s) => ({ decks: { ...s.decks, [conceptPath]: [] } }))
      return
    }
    const cards = await loadDeck(pp, conceptPath)
    set((s) => ({ decks: { ...s.decks, [conceptPath]: cards } }))
  },

  setDeck: async (conceptPath, cards) => {
    set((s) => ({ decks: { ...s.decks, [conceptPath]: cards } }))
    await persistDeck(conceptPath, cards)
  },

  appendCards: async (conceptPath, cards) => {
    const existing = get().decks[conceptPath] ?? []
    const next = [...existing, ...cards]
    set((s) => ({ decks: { ...s.decks, [conceptPath]: next } }))
    await persistDeck(conceptPath, next)
  },

  deleteCard: async (conceptPath, cardId) => {
    const existing = get().decks[conceptPath] ?? []
    const next = existing.filter((c) => c.id !== cardId)
    set((s) => ({ decks: { ...s.decks, [conceptPath]: next } }))
    await persistDeck(conceptPath, next)
  },

  editCard: async (conceptPath, cardId, patch) => {
    const existing = get().decks[conceptPath] ?? []
    const next = existing.map((c) => (c.id === cardId ? { ...c, ...patch } : c))
    set((s) => ({ decks: { ...s.decks, [conceptPath]: next } }))
    await persistDeck(conceptPath, next)
  },

  startSession: (conceptPath: string) => {
    const cards = get().decks[conceptPath] ?? []
    const queue = dueOrder(cards, Date.now())
    set({
      activeSession: {
        conceptPath,
        queue,
        current: queue[0] ?? null,
        finishedIds: [],
      },
    })
  },

  recordRating: async (mastered: boolean) => {
    const session = get().activeSession
    if (!session || !session.current) return
    const conceptPath = session.conceptPath
    const cardId = session.current.id
    const now = Date.now()

    const existing = get().decks[conceptPath] ?? []
    const next = existing.map((c) => {
      if (c.id !== cardId) return c
      const ratings = [...c.ratings, { at: now, mastered }]
      return {
        ...c,
        ratings,
        total: c.total + 1,
        correct: c.correct + (mastered ? 1 : 0),
        lastReviewedAt: now,
      }
    })
    set((s) => ({ decks: { ...s.decks, [conceptPath]: next } }))

    // Advance the queue.
    const remaining = session.queue.slice(1)
    set({
      activeSession: {
        conceptPath,
        queue: remaining,
        current: remaining[0] ?? null,
        finishedIds: [...session.finishedIds, cardId],
      },
    })

    await persistDeck(conceptPath, next)
    void useMasteryStore.getState().recompute()
  },

  endSession: () => {
    set({ activeSession: null })
  },
}))
