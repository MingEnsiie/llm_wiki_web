import { describe, it, expect } from "vitest"
import {
  getCourses,
  hasCourse,
  assignCourse,
  unassignCourse,
  type Frontmatter,
} from "./course-tagging"

describe("course-tagging", () => {
  describe("getCourses", () => {
    it("returns [] for null / undefined / missing field", () => {
      expect(getCourses(null)).toEqual([])
      expect(getCourses(undefined)).toEqual([])
      expect(getCourses({})).toEqual([])
    })

    it("returns [v] for string field", () => {
      expect(getCourses({ course: "math101" })).toEqual(["math101"])
    })

    it("returns array verbatim for array field", () => {
      expect(getCourses({ course: ["math101", "phys201"] })).toEqual([
        "math101",
        "phys201",
      ])
    })

    it("filters empty strings out of arrays", () => {
      const fm: Frontmatter = { course: ["math101", ""] }
      expect(getCourses(fm)).toEqual(["math101"])
    })

    it("returns [] for empty string", () => {
      expect(getCourses({ course: "" })).toEqual([])
    })
  })

  describe("hasCourse", () => {
    it("matches single string", () => {
      expect(hasCourse({ course: "a" }, "a")).toBe(true)
      expect(hasCourse({ course: "a" }, "b")).toBe(false)
    })
    it("matches array", () => {
      expect(hasCourse({ course: ["a", "b"] }, "b")).toBe(true)
      expect(hasCourse({ course: ["a", "b"] }, "c")).toBe(false)
    })
    it("returns false on missing", () => {
      expect(hasCourse({}, "a")).toBe(false)
      expect(hasCourse(null, "a")).toBe(false)
    })
  })

  describe("assignCourse", () => {
    it("adds course on empty fm", () => {
      expect(assignCourse({}, "math").course).toBe("math")
    })

    it("preserves other fields", () => {
      const out = assignCourse({ title: "x" }, "math")
      expect(out.title).toBe("x")
      expect(out.course).toBe("math")
    })

    it("upgrades string -> array when adding new slug", () => {
      const out = assignCourse({ course: "a" }, "b")
      expect(out.course).toEqual(["a", "b"])
    })

    it("appends to existing array", () => {
      const out = assignCourse({ course: ["a"] }, "b")
      expect(out.course).toEqual(["a", "b"])
    })

    it("is idempotent on string", () => {
      const fm: Frontmatter = { course: "a" }
      const out = assignCourse(fm, "a")
      expect(out.course).toBe("a")
    })

    it("is idempotent on array", () => {
      const out = assignCourse({ course: ["a", "b"] }, "a")
      expect(out.course).toEqual(["a", "b"])
    })

    it("does not mutate the input", () => {
      const fm: Frontmatter = { course: ["a"] }
      assignCourse(fm, "b")
      expect(fm.course).toEqual(["a"])
    })

    it("works with null/undefined fm", () => {
      expect(assignCourse(null, "x").course).toBe("x")
      expect(assignCourse(undefined, "x").course).toBe("x")
    })
  })

  describe("unassignCourse", () => {
    it("noop on missing", () => {
      expect(unassignCourse({}, "a")).toEqual({})
      expect(unassignCourse(null, "a")).toEqual({})
    })

    it("removes string field, deleting key entirely", () => {
      const out = unassignCourse({ course: "a", title: "t" }, "a")
      expect("course" in out).toBe(false)
      expect(out.title).toBe("t")
    })

    it("noop when string doesn't match", () => {
      const out = unassignCourse({ course: "a" }, "b")
      expect(out.course).toBe("a")
    })

    it("removes from array, downgrading to string when one left", () => {
      const out = unassignCourse({ course: ["a", "b"] }, "a")
      expect(out.course).toBe("b")
    })

    it("removes from array, deleting key when array empties", () => {
      const out = unassignCourse({ course: ["a"] }, "a")
      expect("course" in out).toBe(false)
    })

    it("preserves array shape when more than one remains", () => {
      const out = unassignCourse({ course: ["a", "b", "c"] }, "b")
      expect(out.course).toEqual(["a", "c"])
    })

    it("noop when slug not in array", () => {
      const out = unassignCourse({ course: ["a", "b"] }, "z")
      expect(out.course).toEqual(["a", "b"])
    })

    it("does not mutate the input", () => {
      const fm: Frontmatter = { course: ["a", "b"] }
      unassignCourse(fm, "a")
      expect(fm.course).toEqual(["a", "b"])
    })
  })
})
