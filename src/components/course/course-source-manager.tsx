import { useEffect, useState, useCallback, useMemo } from "react"
import { FileText, RefreshCw, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useTranslation } from "react-i18next"
import { useWikiStore } from "@/stores/wiki-store"
import { useCourseStore } from "@/stores/course-store"
import { listDirectory, readFile, writeFile } from "@/commands/fs"
import { normalizePath } from "@/lib/path-utils"
import { parseFrontmatter } from "@/lib/frontmatter"
import {
  getCourses,
  hasCourse,
  assignCourse,
  unassignCourse,
} from "@/lib/course-tagging"
import { writeFrontmatterToContent } from "@/lib/source-frontmatter"
import type { FileNode } from "@/types/wiki"

interface SourceEntry {
  path: string
  name: string
  courses: string[]
  parsable: boolean
}

const TEXT_EXTS = new Set(["md", "mdx", "txt", "markdown"])

function flattenFiles(nodes: FileNode[]): FileNode[] {
  const out: FileNode[] = []
  for (const n of nodes) {
    if (n.name.startsWith(".")) continue
    if (n.is_dir && n.children) {
      out.push(...flattenFiles(n.children))
    } else if (!n.is_dir) {
      out.push(n)
    }
  }
  return out
}

function isTextSource(name: string): boolean {
  const idx = name.lastIndexOf(".")
  if (idx < 0) return false
  return TEXT_EXTS.has(name.slice(idx + 1).toLowerCase())
}

export function CourseSourceManager() {
  const { t } = useTranslation()
  const project = useWikiStore((s) => s.project)
  const setSelectedFile = useWikiStore((s) => s.setSelectedFile)
  const setFileContent = useWikiStore((s) => s.setFileContent)
  const courses = useCourseStore((s) => s.courses)
  const activeSlug = useCourseStore((s) => s.activeCourseSlug)
  const [entries, setEntries] = useState<SourceEntry[]>([])
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!project) {
      setEntries([])
      return
    }
    setLoading(true)
    const pp = normalizePath(project.path)
    try {
      const tree = await listDirectory(`${pp}/raw`)
      const files = flattenFiles(tree)
      const out: SourceEntry[] = []
      for (const f of files) {
        if (!isTextSource(f.name)) {
          out.push({ path: f.path, name: f.name, courses: [], parsable: false })
          continue
        }
        try {
          const content = await readFile(f.path)
          const { frontmatter } = parseFrontmatter(content)
          out.push({
            path: f.path,
            name: f.name,
            courses: getCourses(frontmatter),
            parsable: true,
          })
        } catch {
          out.push({ path: f.path, name: f.name, courses: [], parsable: false })
        }
      }
      setEntries(out)
    } catch {
      setEntries([])
    } finally {
      setLoading(false)
    }
  }, [project])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    if (activeSlug === null) return entries
    return entries.filter((e) => e.courses.includes(activeSlug))
  }, [entries, activeSlug])

  const activeCourse = useMemo(
    () => courses.find((c) => c.slug === activeSlug) ?? null,
    [courses, activeSlug],
  )

  async function toggle(entry: SourceEntry, slug: string) {
    if (!entry.parsable) return
    try {
      const content = await readFile(entry.path)
      const { frontmatter } = parseFrontmatter(content)
      const has = hasCourse(frontmatter, slug)
      const next = has
        ? unassignCourse(frontmatter, slug)
        : assignCourse(frontmatter, slug)
      const updated = writeFrontmatterToContent(content, next)
      await writeFile(entry.path, updated)
      setEntries((prev) =>
        prev.map((e) =>
          e.path === entry.path ? { ...e, courses: getCourses(next) } : e,
        ),
      )
    } catch (err) {
      console.error("Failed to toggle course tag:", err)
    }
  }

  async function handleOpen(entry: SourceEntry) {
    setSelectedFile(entry.path)
    try {
      const content = await readFile(entry.path)
      setFileContent(content)
    } catch (err) {
      console.error("Failed to read source:", err)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-2">
          {activeCourse && (
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: activeCourse.color || "#888" }}
            />
          )}
          <h2 className="text-sm font-semibold">
            {activeCourse ? activeCourse.name : t("course.allSources")}
          </h2>
          <span className="text-xs text-muted-foreground">
            {t("course.sourceCount", { count: filtered.length })}
          </span>
        </div>
        <Button variant="ghost" size="icon" onClick={load} title={t("course.refresh")}>
          <RefreshCw className={"h-4 w-4 " + (loading ? "animate-spin" : "")} />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-8 text-center text-sm text-muted-foreground">
            {activeSlug
              ? t("course.noSourcesInCourse")
              : t("course.noSources")}
          </div>
        ) : (
          <div className="flex flex-col gap-1 p-2">
            {filtered.map((e) => (
              <SourceRow
                key={e.path}
                entry={e}
                allCourses={courses}
                onOpen={() => handleOpen(e)}
                onToggleCourse={(slug) => toggle(e, slug)}
              />
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  )
}

function SourceRow({
  entry,
  allCourses,
  onOpen,
  onToggleCourse,
}: {
  entry: SourceEntry
  allCourses: { slug: string; name: string; color?: string }[]
  onOpen: () => void
  onToggleCourse: (slug: string) => void
}) {
  const { t } = useTranslation()
  const [pickerOpen, setPickerOpen] = useState(false)
  const assignable = entry.parsable

  return (
    <div className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent">
      <button
        onClick={onOpen}
        className="flex flex-1 items-center gap-2 truncate text-left"
      >
        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{entry.name}</span>
      </button>
      <div className="flex items-center gap-1">
        {entry.courses.map((slug) => {
          const c = allCourses.find((x) => x.slug === slug)
          return (
            <span
              key={slug}
              className="rounded-full px-1.5 py-0.5 text-[10px] font-medium text-white"
              style={{ backgroundColor: c?.color || "#888" }}
            >
              {c?.name ?? slug}
            </span>
          )
        })}
      </div>
      {assignable && (
        <div className="relative">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title={t("course.assign")}
            onClick={() => setPickerOpen((v) => !v)}
          >
            <Tag className="h-3.5 w-3.5" />
          </Button>
          {pickerOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setPickerOpen(false)}
              />
              <div className="absolute right-0 z-20 mt-1 w-48 rounded-md border bg-popover p-1 shadow-md">
                {allCourses.length === 0 ? (
                  <div className="p-2 text-xs text-muted-foreground">
                    {t("course.empty")}
                  </div>
                ) : (
                  allCourses.map((c) => {
                    const checked = entry.courses.includes(c.slug)
                    return (
                      <button
                        key={c.slug}
                        type="button"
                        onClick={() => onToggleCourse(c.slug)}
                        className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent"
                      >
                        <input
                          type="checkbox"
                          readOnly
                          checked={checked}
                          className="pointer-events-none"
                        />
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: c.color || "#888" }}
                        />
                        <span className="truncate">{c.name}</span>
                      </button>
                    )
                  })
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
