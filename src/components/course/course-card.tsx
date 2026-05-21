import type { Course } from "@/types/study"
import { cn } from "@/lib/utils"

interface CourseCardProps {
  course: Course
  active?: boolean
  sourceCount?: number
  onClick?: () => void
}

export function CourseCard({ course, active, sourceCount, onClick }: CourseCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative flex h-24 w-full flex-col justify-between overflow-hidden rounded-lg border bg-card p-3 text-left transition-colors hover:bg-accent",
        active && "border-foreground/40 ring-1 ring-foreground/20",
      )}
    >
      <span
        className="absolute left-0 top-0 h-full w-1.5"
        style={{ backgroundColor: course.color || "#888" }}
      />
      <div className="ml-2 truncate text-sm font-medium">{course.name}</div>
      <div className="ml-2 flex items-center justify-between text-xs text-muted-foreground">
        <span className="truncate">{course.slug}</span>
        {typeof sourceCount === "number" && (
          <span className="ml-2 shrink-0">{sourceCount}</span>
        )}
      </div>
    </button>
  )
}
