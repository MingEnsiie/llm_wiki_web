import { useTranslation } from "react-i18next"
import {
  Pen,
  Triangle,
  X,
  Lasso,
  Eraser,
  Trash2,
} from "lucide-react"
import type { ReactNode } from "react"
import type { ToolMode } from "./ink-overlay"

interface AnnotationToolbarProps {
  mode: ToolMode
  onModeChange: (m: ToolMode) => void
  onClearStrokes: () => void
  slot?: ReactNode
}

export function AnnotationToolbar({
  mode,
  onModeChange,
  onClearStrokes,
  slot,
}: AnnotationToolbarProps) {
  const { t } = useTranslation()

  const btn = (m: ToolMode, label: string, Icon: typeof Pen) => (
    <button
      type="button"
      onClick={() => onModeChange(m)}
      title={label}
      aria-label={label}
      aria-pressed={mode === m}
      className={`flex h-8 items-center gap-1 rounded px-2 text-xs ${
        mode === m
          ? "bg-primary text-primary-foreground"
          : "hover:bg-muted"
      }`}
    >
      <Icon className="h-4 w-4" />
    </button>
  )

  return (
    <div className="flex items-center gap-1 border-b border-border px-2 py-1">
      {btn("pen", t("study.toolbar.pen"), Pen)}
      {btn(
        "force-important",
        t("study.toolbar.markImportant"),
        Triangle,
      )}
      {btn("force-wrong", t("study.toolbar.markWrong"), X)}
      {btn("lasso", t("study.toolbar.lassoNote"), Lasso)}
      {btn("eraser", t("study.toolbar.eraser"), Eraser)}
      <button
        type="button"
        onClick={onClearStrokes}
        title={t("study.toolbar.clearStrokes")}
        aria-label={t("study.toolbar.clearStrokes")}
        className="flex h-8 items-center gap-1 rounded px-2 text-xs hover:bg-muted"
      >
        <Trash2 className="h-4 w-4" />
      </button>
      <div className="ml-auto flex items-center gap-1" data-import-slot>
        {slot}
      </div>
    </div>
  )
}
