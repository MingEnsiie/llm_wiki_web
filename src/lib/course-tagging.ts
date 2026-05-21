import type { FrontmatterValue } from "@/lib/frontmatter"

export type Frontmatter = Record<string, FrontmatterValue>

export function getCourses(fm: Frontmatter | null | undefined): string[] {
  if (!fm) return []
  const v = fm.course
  if (v === undefined) return []
  if (Array.isArray(v)) return v.filter((s) => typeof s === "string" && s.length > 0)
  if (typeof v === "string" && v.length > 0) return [v]
  return []
}

export function hasCourse(
  fm: Frontmatter | null | undefined,
  slug: string,
): boolean {
  return getCourses(fm).includes(slug)
}

export function assignCourse(fm: Frontmatter | null | undefined, slug: string): Frontmatter {
  const base: Frontmatter = { ...(fm ?? {}) }
  const existing = base.course
  if (existing === undefined) {
    base.course = slug
    return base
  }
  if (typeof existing === "string") {
    if (existing === slug) return base
    base.course = [existing, slug]
    return base
  }
  if (Array.isArray(existing)) {
    if (existing.includes(slug)) return base
    base.course = [...existing, slug]
    return base
  }
  base.course = slug
  return base
}

export function unassignCourse(fm: Frontmatter | null | undefined, slug: string): Frontmatter {
  const base: Frontmatter = { ...(fm ?? {}) }
  const existing = base.course
  if (existing === undefined) return base
  if (typeof existing === "string") {
    if (existing === slug) {
      delete base.course
    }
    return base
  }
  if (Array.isArray(existing)) {
    const filtered = existing.filter((s) => s !== slug)
    if (filtered.length === existing.length) return base
    if (filtered.length === 0) {
      delete base.course
    } else if (filtered.length === 1) {
      base.course = filtered[0]
    } else {
      base.course = filtered
    }
    return base
  }
  return base
}
