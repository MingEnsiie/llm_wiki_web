import { listDirectory, readFile } from "@/commands/fs"
import { parseFrontmatter } from "@/lib/frontmatter"
import type { FileNode } from "@/types/wiki"
import type { NeighbourSummary } from "./outline-llm"

const WIKILINK_RE = /\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g

function flattenMd(nodes: FileNode[]): FileNode[] {
  const out: FileNode[] = []
  for (const n of nodes) {
    if (n.is_dir && n.children) out.push(...flattenMd(n.children))
    else if (!n.is_dir && n.name.endsWith(".md")) out.push(n)
  }
  return out
}

function fileLabel(name: string): string {
  return name.replace(/\.md$/, "")
}

/**
 * Index every wiki .md file in the project so we can resolve a
 * `[[wikilink]]` target (which is just a filename without `.md`) back
 * to its absolute path. Used both for neighbour resolution AND for the
 * outline post-processing allowlist.
 */
export async function buildWikiFileIndex(
  projectPath: string,
): Promise<Map<string, string>> {
  const index = new Map<string, string>()
  const wikiRoot = `${projectPath.replace(/\/+$/, "")}/wiki`
  let tree: FileNode[]
  try {
    tree = await listDirectory(wikiRoot)
  } catch {
    return index
  }
  for (const file of flattenMd(tree)) {
    const label = fileLabel(file.name)
    // First-write wins; deeper duplicates are extremely rare and the
    // wikilink semantics in this codebase don't disambiguate by path.
    if (!index.has(label)) index.set(label, file.path)
  }
  return index
}

function bodyOf(content: string): string {
  return parseFrontmatter(content).body
}

function snippetOf(body: string, max = 200): string {
  // Strip wikilink brackets and collapse whitespace for a cleaner snippet.
  const cleaned = body
    .replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g, (_m, t, a) => (a?.trim() || t.trim()))
    .replace(/\s+/g, " ")
    .trim()
  if (cleaned.length <= max) return cleaned
  return cleaned.slice(0, max).trimEnd() + "…"
}

/**
 * Read `conceptPath`, parse `[[wikilinks]]`, and resolve each link to
 * a real wiki file. Returns up to `limit` neighbour summaries.
 */
export async function findNeighbours(
  projectPath: string,
  conceptPath: string,
  limit = 10,
): Promise<NeighbourSummary[]> {
  let body = ""
  try {
    body = bodyOf(await readFile(conceptPath))
  } catch {
    return []
  }

  const index = await buildWikiFileIndex(projectPath)

  const seen = new Set<string>()
  const out: NeighbourSummary[] = []
  let m: RegExpExecArray | null
  WIKILINK_RE.lastIndex = 0
  while ((m = WIKILINK_RE.exec(body)) !== null) {
    if (out.length >= limit) break
    const target = m[1].trim()
    if (seen.has(target)) continue
    seen.add(target)
    const path = index.get(target)
    if (!path || path === conceptPath) continue
    let neighbourBody = ""
    try {
      neighbourBody = bodyOf(await readFile(path))
    } catch {
      // unreadable — still emit the entry without a snippet.
    }
    out.push({ path, label: target, snippet: snippetOf(neighbourBody) })
  }
  return out
}
