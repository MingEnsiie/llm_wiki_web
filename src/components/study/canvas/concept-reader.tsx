import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { readFile } from "@/commands/fs"
import { parseFrontmatter } from "@/lib/frontmatter"
import { WikiReader } from "@/components/editor/wiki-reader"

interface ConceptReaderProps {
  conceptPath: string | null
}

export function ConceptReader({ conceptPath }: ConceptReaderProps) {
  const { t } = useTranslation()
  const [body, setBody] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!conceptPath) {
      setBody("")
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    readFile(conceptPath)
      .then((raw) => {
        if (cancelled) return
        const { body } = parseFrontmatter(raw)
        setBody(body)
      })
      .catch((e) => {
        if (!cancelled) setError(String(e))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [conceptPath])

  if (!conceptPath) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-xs text-muted-foreground">
        {t("study.empty.noConcept")}
      </div>
    )
  }
  if (loading) {
    return (
      <div className="p-4 text-xs text-muted-foreground">
        {t("study.loading")}
      </div>
    )
  }
  if (error) {
    return <div className="p-4 text-xs text-destructive">{error}</div>
  }
  return (
    <div className="h-full overflow-auto p-4">
      <WikiReader body={body} />
    </div>
  )
}
