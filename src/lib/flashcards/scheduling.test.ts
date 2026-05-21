import { describe, it, expect } from "vitest"
import type { Flashcard } from "@/types/study"
import { priority, dueOrder } from "./scheduling"

function mk(partial: Partial<Flashcard> & { id: string }): Flashcard {
  return {
    conceptPath: "/p/wiki/concepts/x.md",
    type: "qa",
    front: "f",
    back: "b",
    ratings: [],
    total: 0,
    correct: 0,
    createdAt: 0,
    ...partial,
  }
}

const NOW = 10 * 24 * 3600 * 1000

describe("priority", () => {
  it("returns 1.0 for an unseen card", () => {
    expect(priority(mk({ id: "a" }), NOW)).toBe(1.0)
  })

  it("is 0 when fully mastered (correct === total) regardless of age", () => {
    const c = mk({ id: "a", total: 4, correct: 4, lastReviewedAt: NOW - 1000 })
    expect(priority(c, NOW)).toBe(0)
  })

  it("halves every 3 days", () => {
    const c = mk({ id: "a", total: 4, correct: 0, lastReviewedAt: NOW - 3 * 24 * 3600 * 1000 })
    expect(priority(c, NOW)).toBeCloseTo(0.5, 5)
  })

  it("clamps negative age to 0", () => {
    const c = mk({ id: "a", total: 2, correct: 0, lastReviewedAt: NOW + 1000 })
    expect(priority(c, NOW)).toBe(1)
  })

  it("partial mastery + recent review yields small priority", () => {
    const c = mk({ id: "a", total: 4, correct: 3, lastReviewedAt: NOW - 1000 })
    const p = priority(c, NOW)
    expect(p).toBeGreaterThan(0)
    expect(p).toBeLessThan(0.3)
  })
})

describe("dueOrder", () => {
  it("returns cards sorted by descending priority, stable on ties", () => {
    const a = mk({ id: "a" }) // unseen → 1.0
    const b = mk({ id: "b", total: 2, correct: 1, lastReviewedAt: NOW }) // 0.5
    const c = mk({ id: "c", total: 4, correct: 4, lastReviewedAt: NOW }) // 0
    const d = mk({ id: "d" }) // 1.0 (tied with a)
    const ordered = dueOrder([c, b, a, d], NOW)
    expect(ordered.map((x) => x.id)).toEqual(["a", "d", "b", "c"])
  })

  it("does not mutate the input array", () => {
    const arr = [mk({ id: "a" }), mk({ id: "b", total: 1, correct: 1, lastReviewedAt: NOW })]
    const ids = arr.map((c) => c.id)
    dueOrder(arr, NOW)
    expect(arr.map((c) => c.id)).toEqual(ids)
  })
})
