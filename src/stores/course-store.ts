import { create } from "zustand"
import { readFile, writeFile, createDirectory, fileExists } from "@/commands/fs"
import { useWikiStore } from "@/stores/wiki-store"
import { normalizePath } from "@/lib/path-utils"
import type { Course } from "@/types/study"

const COURSES_REL = ".llm-wiki/courses.json"

interface CourseState {
  courses: Course[]
  activeCourseSlug: string | null
  loadCourses: () => Promise<void>
  addCourse: (course: Course) => Promise<void>
  removeCourse: (slug: string) => Promise<void>
  updateCourse: (slug: string, patch: Partial<Course>) => Promise<void>
  setActiveCourse: (slug: string | null) => void
}

function projectPath(): string | null {
  const p = useWikiStore.getState().project
  return p ? normalizePath(p.path) : null
}

async function persist(courses: Course[]): Promise<void> {
  const pp = projectPath()
  if (!pp) return
  await createDirectory(`${pp}/.llm-wiki`).catch(() => {})
  await writeFile(`${pp}/${COURSES_REL}`, JSON.stringify(courses, null, 2))
}

export const useCourseStore = create<CourseState>((set, get) => ({
  courses: [],
  activeCourseSlug: null,

  loadCourses: async () => {
    const pp = projectPath()
    if (!pp) {
      set({ courses: [], activeCourseSlug: null })
      return
    }
    const path = `${pp}/${COURSES_REL}`
    try {
      if (!(await fileExists(path))) {
        set({ courses: [] })
        return
      }
      const raw = await readFile(path)
      const parsed = JSON.parse(raw) as Course[]
      const courses = Array.isArray(parsed) ? parsed : []
      const active = get().activeCourseSlug
      const stillExists = active && courses.some((c) => c.slug === active)
      set({ courses, activeCourseSlug: stillExists ? active : null })
    } catch {
      set({ courses: [] })
    }
  },

  addCourse: async (course) => {
    const exists = get().courses.some((c) => c.slug === course.slug)
    if (exists) return
    const next = [...get().courses, course]
    set({ courses: next })
    await persist(next)
  },

  removeCourse: async (slug) => {
    const next = get().courses.filter((c) => c.slug !== slug)
    const active = get().activeCourseSlug === slug ? null : get().activeCourseSlug
    set({ courses: next, activeCourseSlug: active })
    await persist(next)
  },

  updateCourse: async (slug, patch) => {
    const next = get().courses.map((c) =>
      c.slug === slug ? { ...c, ...patch, slug: c.slug } : c,
    )
    set({ courses: next })
    await persist(next)
  },

  setActiveCourse: (slug) => set({ activeCourseSlug: slug }),
}))
