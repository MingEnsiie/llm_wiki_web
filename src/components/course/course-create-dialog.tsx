import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useTranslation } from "react-i18next"
import { useCourseStore } from "@/stores/course-store"

const PRESET_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#6366f1",
]

function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
}

interface CourseCreateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CourseCreateDialog({ open, onOpenChange }: CourseCreateDialogProps) {
  const { t } = useTranslation()
  const [name, setName] = useState("")
  const [color, setColor] = useState(PRESET_COLORS[0])
  const [error, setError] = useState("")
  const courses = useCourseStore((s) => s.courses)
  const addCourse = useCourseStore((s) => s.addCourse)

  function reset() {
    setName("")
    setColor(PRESET_COLORS[0])
    setError("")
  }

  async function handleCreate() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError(t("course.nameRequired"))
      return
    }
    const slug = slugify(trimmed)
    if (!slug) {
      setError(t("course.slugInvalid"))
      return
    }
    if (courses.some((c) => c.slug === slug)) {
      setError(t("course.slugExists"))
      return
    }
    await addCourse({
      slug,
      name: trimmed,
      color,
      createdAt: Date.now(),
    })
    reset()
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) reset(); onOpenChange(o) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("course.newTitle")}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="course-name">{t("course.name")}</Label>
            <Input
              id="course-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("course.namePlaceholder")}
              autoFocus
            />
            {name.trim() && (
              <p className="text-xs text-muted-foreground">
                {t("course.slugPreview")}: <code>{slugify(name)}</code>
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label>{t("course.color")}</Label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={
                    "h-7 w-7 rounded-full border-2 " +
                    (color === c ? "border-foreground" : "border-transparent")
                  }
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("course.cancel")}
          </Button>
          <Button onClick={handleCreate}>{t("course.create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
