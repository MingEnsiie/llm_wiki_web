import { useTranslation } from "react-i18next"
import { Trash2 } from "lucide-react"
import type { Annotation } from "@/types/study"

interface AnnotationListProps {
  annotations: Annotation[]
  onSelect: (ann: Annotation) => void
  onDelete: (id: string) => void
}

const KIND_BADGE: Record<Annotation["kind"], string> = {
  important: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300",
  wrong: "bg-red-500/20 text-red-700 dark:text-red-300",
  note: "bg-blue-500/20 text-blue-700 dark:text-blue-300",
}

export function AnnotationList({
  annotations,
  onSelect,
  onDelete,
}: AnnotationListProps) {
  const { t } = useTranslation()
  if (annotations.length === 0) {
    return (
      <div className="p-4 text-xs text-muted-foreground">
        {t("study.list.empty")}
      </div>
    )
  }
  const sorted = [...annotations].sort(
    (a, b) => (a.page ?? 0) - (b.page ?? 0) || a.createdAt - b.createdAt,
  )
  return (
    <div className="flex h-full flex-col overflow-auto">
      <div className="border-b border-border px-3 py-2 text-xs font-semibold uppercase text-muted-foreground">
        {t("study.list.title")} ({annotations.length})
      </div>
      <ul className="flex-1">
        {sorted.map((ann) => (
          <li
            key={ann.id}
            className="group flex items-start gap-2 border-b border-border/50 px-3 py-2 hover:bg-muted/40"
          >
            <button
              type="button"
              onClick={() => onSelect(ann)}
              className="flex-1 text-left"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] uppercase ${KIND_BADGE[ann.kind]}`}
                >
                  {t(`study.kind.${ann.kind}`)}
                </span>
                {ann.page !== undefined && (
                  <span className="text-[10px] text-muted-foreground">
                    p.{ann.page}
                  </span>
                )}
              </div>
              {ann.selection.text && (
                <div className="mt-1 line-clamp-2 text-xs text-foreground/80">
                  {ann.selection.text}
                </div>
              )}
              {ann.note && (
                <div className="mt-1 text-xs italic text-muted-foreground">
                  {ann.note}
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => onDelete(ann.id)}
              aria-label={t("study.list.delete")}
              title={t("study.list.delete")}
              className="opacity-0 transition group-hover:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
