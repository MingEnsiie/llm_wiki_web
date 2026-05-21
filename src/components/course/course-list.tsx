import { useEffect, useState } from "react"
import { Plus, Layers, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useTranslation } from "react-i18next"
import { useCourseStore } from "@/stores/course-store"
import { useWikiStore } from "@/stores/wiki-store"
import { CourseCard } from "./course-card"
import { CourseCreateDialog } from "./course-create-dialog"
import { cn } from "@/lib/utils"

export function CourseList() {
  const { t } = useTranslation()
  const project = useWikiStore((s) => s.project)
  const courses = useCourseStore((s) => s.courses)
  const activeSlug = useCourseStore((s) => s.activeCourseSlug)
  const setActive = useCourseStore((s) => s.setActiveCourse)
  const loadCourses = useCourseStore((s) => s.loadCourses)
  const removeCourse = useCourseStore((s) => s.removeCourse)
  const [creating, setCreating] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)

  useEffect(() => {
    loadCourses()
  }, [project, loadCourses])

  useEffect(() => {
    if (!pendingDelete) return
    const t = setTimeout(() => setPendingDelete(null), 5000)
    return () => clearTimeout(t)
  }, [pendingDelete])

  function handleDelete(slug: string) {
    if (pendingDelete === slug) {
      setPendingDelete(null)
      removeCourse(slug)
    } else {
      setPendingDelete(slug)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="text-sm font-semibold">{t("course.title")}</h2>
        <Button size="sm" onClick={() => setCreating(true)}>
          <Plus className="mr-1 h-4 w-4" />
          {t("course.new")}
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setActive(null)}
            className={cn(
              "flex h-24 flex-col items-start justify-between rounded-lg border bg-card p-3 text-left transition-colors hover:bg-accent",
              activeSlug === null && "border-foreground/40 ring-1 ring-foreground/20",
            )}
          >
            <Layers className="h-4 w-4 text-muted-foreground" />
            <div>
              <div className="text-sm font-medium">{t("course.allSources")}</div>
              <div className="text-xs text-muted-foreground">
                {t("course.allSourcesHint")}
              </div>
            </div>
          </button>

          {courses.map((c) => (
            <div key={c.slug} className="relative">
              <CourseCard
                course={c}
                active={activeSlug === c.slug}
                onClick={() => setActive(c.slug)}
              />
              <Button
                variant={pendingDelete === c.slug ? "destructive" : "ghost"}
                size="icon"
                className="absolute right-1 top-1 h-6 w-6"
                title={
                  pendingDelete === c.slug
                    ? t("course.confirmDelete")
                    : t("course.delete")
                }
                onClick={(e) => {
                  e.stopPropagation()
                  handleDelete(c.slug)
                }}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          ))}

          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex h-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed bg-card text-sm text-muted-foreground transition-colors hover:bg-accent"
          >
            <Plus className="h-5 w-5" />
            {t("course.new")}
          </button>
        </div>

        {courses.length === 0 && (
          <p className="px-4 pb-3 text-xs text-muted-foreground">
            {t("course.empty")}
          </p>
        )}
      </ScrollArea>

      <CourseCreateDialog open={creating} onOpenChange={setCreating} />
    </div>
  )
}
