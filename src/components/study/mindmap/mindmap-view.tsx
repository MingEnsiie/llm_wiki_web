import { useEffect, useRef, useState, useCallback } from "react"
import { useTranslation } from "react-i18next"
import { Transformer } from "markmap-lib"
import { Markmap } from "markmap-view"
import { usePageStore } from "@/stores/page-store"
import { useWikiStore } from "@/stores/wiki-store"
import { parseFrontmatter } from "@/lib/frontmatter"
import { readFile } from "@/commands/fs"
import {
  conceptPathToSlug,
  relativeConceptPath,
  getCachedOutline,
  setCachedOutline,
} from "@/lib/mindmap/cache"
import { generateOutline } from "@/lib/mindmap/outline-llm"
import {
  buildWikiFileIndex,
  findNeighbours,
} from "@/lib/mindmap/concept-neighbours"

const transformer = new Transformer()

function extractTitle(content: string, fallback: string): string {
  const fm = parseFrontmatter(content)
  const t = fm.frontmatter?.["title"]
  if (typeof t === "string" && t.trim()) return t.trim()
  const h = fm.body.match(/^#\s+(.+)$/m)
  if (h) return h[1].trim()
  return fallback
}

function fileLabel(path: string): string {
  const name = path.split("/").pop() ?? path
  return name.replace(/\.md$/, "")
}

export function MindmapView() {
  const { t } = useTranslation()
  const conceptPath = usePageStore((s) => s.activeConceptPath)
  const setActiveConcept = usePageStore((s) => s.setActiveConcept)
  const setStudyTab = usePageStore((s) => s.setStudyTab)
  const projectPath = useWikiStore((s) => s.project?.path ?? null)
  const llmConfig = useWikiStore((s) => s.llmConfig)

  const svgRef = useRef<SVGSVGElement | null>(null)
  const mmRef = useRef<Markmap | null>(null)
  /** label-only map: clicking a node with this text -> open this path. */
  const labelToPathRef = useRef<Map<string, string>>(new Map())

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [outline, setOutline] = useState<string | null>(null)

  const load = useCallback(async (forceRefresh: boolean) => {
    if (!conceptPath || !projectPath) return
    setError(null)
    setBusy(true)
    try {
      const slug = conceptPathToSlug(relativeConceptPath(projectPath, conceptPath))

      let md = forceRefresh ? null : await getCachedOutline(projectPath, slug)
      const fileIndex = await buildWikiFileIndex(projectPath)
      const allowlist = new Set(fileIndex.keys())

      if (!md) {
        const raw = await readFile(conceptPath)
        const fm = parseFrontmatter(raw)
        const conceptName = extractTitle(raw, fileLabel(conceptPath))
        const neighbours = await findNeighbours(projectPath, conceptPath)
        md = await generateOutline({
          llmConfig,
          conceptName,
          conceptBody: fm.body,
          neighbours,
          wikilinkAllowlist: allowlist,
        })
        await setCachedOutline(projectPath, slug, md)
      }

      // Build the label -> path map from `[[wikilink]]` occurrences in
      // the outline, resolved via the same file index. Markmap renders
      // wikilinks as plain text inside <g> nodes, so we match by the
      // raw `[[Label]]` substring on click.
      const map = new Map<string, string>()
      const re = /\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g
      let m: RegExpExecArray | null
      while ((m = re.exec(md)) !== null) {
        const target = m[1].trim()
        const alias = m[2]?.trim()
        const display = alias || target
        const p = fileIndex.get(target)
        if (p) {
          map.set(display, p)
          map.set(target, p)
        }
      }
      labelToPathRef.current = map

      setOutline(md)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }, [conceptPath, projectPath, llmConfig])

  useEffect(() => {
    setOutline(null)
    if (conceptPath && projectPath) void load(false)
  }, [conceptPath, projectPath, load])

  // Render the outline into the SVG via markmap.
  useEffect(() => {
    if (!outline || !svgRef.current) return
    const { root } = transformer.transform(outline)
    if (!mmRef.current) {
      mmRef.current = Markmap.create(svgRef.current, undefined, root)
    } else {
      void mmRef.current.setData(root)
      void mmRef.current.fit()
    }
  }, [outline])

  // Tear down the markmap instance when conceptPath changes (so a stale
  // d3 selection doesn't keep pointing at the previous SVG element).
  useEffect(() => () => {
    mmRef.current?.destroy()
    mmRef.current = null
  }, [conceptPath])

  // Click delegation: walk up from the click target to the nearest <g>
  // inside the markmap; use its text content to look up a concept path.
  const handleSvgClick = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const map = labelToPathRef.current
    if (map.size === 0) return
    let el: Element | null = e.target as Element
    while (el && el !== e.currentTarget) {
      if (el.tagName === "g" || el.tagName === "G") {
        const text = (el.textContent || "").trim()
        if (text) {
          // Try exact then bracket-stripped match.
          const direct = map.get(text)
          const stripped = text.replace(/^\[\[|\]\]$/g, "")
          const path = direct || map.get(stripped)
          if (path) {
            setActiveConcept(path)
            setStudyTab("canvas")
            return
          }
        }
      }
      el = el.parentElement
    }
  }, [setActiveConcept, setStudyTab])

  if (!conceptPath) {
    return (
      <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
        {t("mindmap.pickConcept")}
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <button
          type="button"
          className="rounded border border-border bg-background px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
          onClick={() => void load(true)}
          disabled={busy}
        >
          {t("mindmap.regenerate")}
        </button>
        {busy && (
          <span className="text-xs text-muted-foreground">
            {t("mindmap.generating")}
          </span>
        )}
        {error && (
          <span className="text-xs text-destructive">
            {t("mindmap.error")}: {error}
          </span>
        )}
      </div>
      <div className="min-h-0 flex-1">
        <svg
          ref={svgRef}
          onClick={handleSvgClick}
          className="h-full w-full"
          style={{ display: "block" }}
        />
      </div>
    </div>
  )
}

export default MindmapView
