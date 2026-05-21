import yaml from "js-yaml"
import { parseFrontmatter, type FrontmatterValue } from "@/lib/frontmatter"
import { assignCourse, type Frontmatter } from "@/lib/course-tagging"
import { useCourseStore } from "@/stores/course-store"

export function serializeFrontmatter(fm: Frontmatter): string {
  if (!fm || Object.keys(fm).length === 0) return ""
  const yamlPayload = yaml.dump(fm, { lineWidth: -1, noRefs: true }).trimEnd()
  return `---\n${yamlPayload}\n---\n`
}

export function writeFrontmatterToContent(content: string, fm: Frontmatter): string {
  const { body } = parseFrontmatter(content)
  const block = serializeFrontmatter(fm)
  if (!block) return body
  if (body.startsWith("\n")) return block + body.slice(1)
  return block + (body.length > 0 ? "\n" + body : "")
}

export function applyActiveCourse(fm: Frontmatter | null | undefined): Frontmatter {
  const active = useCourseStore.getState().activeCourseSlug
  if (!active) return { ...(fm ?? {}) }
  return assignCourse(fm, active)
}

export type { FrontmatterValue }
