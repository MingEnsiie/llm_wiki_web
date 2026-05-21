import type { Flashcard } from "@/types/study"

const THREE_DAYS_MS = 3 * 24 * 3600 * 1000

/**
 * Priority of a card for the next study session.
 *
 *   total === 0  -> 1.0 (max — never seen, always due)
 *   else         -> (1 - correct/total) * 0.5 ** ((now - lastReviewedAt) / 3d)
 *
 * Cards with a low success ratio float to the top; freshly-reviewed cards
 * decay so a recently-mastered card doesn't keep showing up.
 */
export function priority(card: Flashcard, now: number): number {
  if (card.total === 0) return 1.0
  const ratioWrong = 1 - card.correct / card.total
  const last = card.lastReviewedAt ?? 0
  const ageMs = Math.max(0, now - last)
  const decay = Math.pow(0.5, ageMs / THREE_DAYS_MS)
  return ratioWrong * decay
}

/** Stable sort by descending priority. */
export function dueOrder(cards: Flashcard[], now: number): Flashcard[] {
  return cards
    .map((c, i) => ({ c, i, p: priority(c, now) }))
    .sort((a, b) => (b.p - a.p) || (a.i - b.i))
    .map((x) => x.c)
}
