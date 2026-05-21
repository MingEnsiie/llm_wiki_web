import {
  readFile,
  writeFile,
  fileExists,
  createDirectory,
  listDirectory,
} from "@/commands/fs"
import type { Flashcard } from "@/types/study"

/** Strip a project root prefix and produce a flat slug. */
export function conceptSlug(conceptPath: string, projectPath: string): string {
  const root = projectPath.replace(/\/+$/, "")
  let rel = conceptPath
  if (conceptPath.startsWith(root + "/")) rel = conceptPath.slice(root.length + 1)
  return rel.replace(/\.md$/, "").replace(/\//g, "__")
}

function flashcardsDir(projectPath: string): string {
  return `${projectPath.replace(/\/+$/, "")}/.llm-wiki/flashcards`
}

function deckPath(projectPath: string, conceptPath: string): string {
  return `${flashcardsDir(projectPath)}/${conceptSlug(conceptPath, projectPath)}.json`
}

function unslug(slug: string, projectPath: string): string {
  return `${projectPath.replace(/\/+$/, "")}/${slug.replace(/__/g, "/")}.md`
}

export async function loadDeck(
  projectPath: string,
  conceptPath: string,
): Promise<Flashcard[]> {
  const path = deckPath(projectPath, conceptPath)
  try {
    if (!(await fileExists(path))) return []
  } catch {
    return []
  }
  try {
    const raw = await readFile(path)
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed as Flashcard[]
    if (parsed && Array.isArray((parsed as { cards?: unknown }).cards)) {
      return (parsed as { cards: Flashcard[] }).cards
    }
    return []
  } catch (e) {
    console.warn("[flashcards] failed to parse deck", path, e)
    return []
  }
}

export async function saveDeck(
  projectPath: string,
  conceptPath: string,
  cards: Flashcard[],
): Promise<void> {
  await createDirectory(flashcardsDir(projectPath)).catch(() => {})
  await writeFile(deckPath(projectPath, conceptPath), JSON.stringify(cards, null, 2))
}

export async function loadAllDecks(
  projectPath: string,
): Promise<Record<string, Flashcard[]>> {
  const dir = flashcardsDir(projectPath)
  const out: Record<string, Flashcard[]> = {}
  let entries
  try {
    entries = await listDirectory(dir)
  } catch {
    return out
  }
  for (const entry of entries ?? []) {
    if (entry.is_dir) continue
    if (!entry.name.endsWith(".json")) continue
    const slug = entry.name.replace(/\.json$/, "")
    const conceptPath = unslug(slug, projectPath)
    const cards = await loadDeck(projectPath, conceptPath)
    out[conceptPath] = cards
  }
  return out
}
