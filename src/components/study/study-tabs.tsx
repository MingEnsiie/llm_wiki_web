import { useTranslation } from "react-i18next"
import type { StudyTab } from "@/stores/page-store"

interface StudyTabsProps {
  active: StudyTab
  onChange: (t: StudyTab) => void
}

export function StudyTabs({ active, onChange }: StudyTabsProps) {
  const { t } = useTranslation()
  const tabs: { id: StudyTab; label: string }[] = [
    { id: "canvas", label: t("study.tabs.canvas") },
    { id: "mindmap", label: t("study.tabs.mindmap") },
    { id: "flashcards", label: t("study.tabs.flashcards") },
  ]
  return (
    <div className="flex items-center gap-1 border-b border-border bg-background px-2">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          aria-pressed={active === tab.id}
          className={`relative px-3 py-2 text-xs font-medium transition ${
            active === tab.id
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {tab.label}
          {active === tab.id && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
          )}
        </button>
      ))}
    </div>
  )
}
