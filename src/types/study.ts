/**
 * Shared types for the Phase 2 "course-centric" features:
 * courses, annotations, flashcards, mastery.
 *
 * Storage paths (relative to the vault root):
 *   .llm-wiki/courses.json                         -> Course[]
 *   .llm-wiki/annotations/<sourceHash>.jsonl       -> Annotation per line
 *   .llm-wiki/flashcards/<conceptSlug>.json        -> { cards: Flashcard[] }
 *   .llm-wiki/mindmaps/<conceptSlug>.md            -> markmap outline cache
 *   .llm-wiki/wrongbook/inbox.jsonl                -> { annotationId, text, ... }
 *   wiki/USER.md                                   -> append-only profile
 *   wiki/MASTERY.md                                -> regenerated table
 */

/** Course = a tag inside a single vault. Frontmatter on each source/wiki
 *  page references the slug via `course: <slug>` (string OR string[]). */
export interface Course {
  slug: string
  name: string
  color?: string
  description?: string
  createdAt: number
}

export type AnnotationKind = "important" | "wrong" | "note"
export type AnnotationOrigin = "ink" | "image-vision" | "pdf-import"

/** bbox is `[x, y, width, height]` expressed as fractions of the page
 *  (0..1) so it's resolution-independent. */
export interface AnnotationSelection {
  bbox: [number, number, number, number]
  /** Underlying text under the selection, when known. */
  text?: string
  /** Raw stroke vectors. Only present for `origin === "ink"`. Each stroke
   *  is an array of `[x, y]` (or `[x, y, pressure]`) points in page % space. */
  strokes?: number[][][]
}

export interface Annotation {
  id: string
  /** Project-absolute path of the annotated source. */
  sourcePath: string
  /** 1-based page index for paginated sources (PDF). Undefined for images. */
  page?: number
  kind: AnnotationKind
  origin: AnnotationOrigin
  selection: AnnotationSelection
  /** Free-form user note attached to the mark. */
  note?: string
  /** Wiki concept paths the annotation has been linked to (filled async). */
  conceptRefs: string[]
  createdAt: number
}

export type FlashcardType = "qa" | "cloze"

export interface FlashcardRating {
  at: number
  mastered: boolean
}

export interface Flashcard {
  id: string
  /** Wiki concept path this card belongs to. */
  conceptPath: string
  type: FlashcardType
  /** Markdown. */
  front: string
  /** Markdown. */
  back: string
  /** Source paths the card was generated from (optional traceability). */
  sourceRefs?: string[]
  ratings: FlashcardRating[]
  /** Denormalized: ratings.length. */
  total: number
  /** Denormalized: ratings.filter(r => r.mastered).length. */
  correct: number
  lastReviewedAt?: number
  createdAt: number
}

export interface MasteryRow {
  conceptPath: string
  conceptLabel: string
  total: number
  correct: number
  lastReviewedAt?: number
}
