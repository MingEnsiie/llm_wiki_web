import { readFile, writeFile, createDirectory } from "@/commands/fs"

/**
 * Convert a project-relative concept path (e.g. "wiki/concepts/rope.md")
 * into a flat filesystem-safe slug ("wiki__concepts__rope") used as the
 * cache filename under `.llm-wiki/mindmaps/`.
 */
export function conceptPathToSlug(relativePath: string): string {
  return relativePath.replace(/\.md$/, "").replace(/\//g, "__")
}

/**
 * Strip a project root prefix from an absolute concept path so we can
 * compute a stable cache slug regardless of where the vault lives on
 * disk.
 */
export function relativeConceptPath(projectPath: string, conceptPath: string): string {
  const root = projectPath.replace(/\/+$/, "")
  if (conceptPath.startsWith(root + "/")) return conceptPath.slice(root.length + 1)
  return conceptPath
}

function cacheDir(projectPath: string): string {
  return `${projectPath.replace(/\/+$/, "")}/.llm-wiki/mindmaps`
}

function cachePath(projectPath: string, conceptSlug: string): string {
  return `${cacheDir(projectPath)}/${conceptSlug}.md`
}

export async function getCachedOutline(
  projectPath: string,
  conceptSlug: string,
): Promise<string | null> {
  try {
    return await readFile(cachePath(projectPath, conceptSlug))
  } catch {
    return null
  }
}

export async function setCachedOutline(
  projectPath: string,
  conceptSlug: string,
  md: string,
): Promise<void> {
  await createDirectory(cacheDir(projectPath))
  await writeFile(cachePath(projectPath, conceptSlug), md)
}
