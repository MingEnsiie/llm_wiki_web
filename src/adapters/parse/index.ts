/**
 * Document preprocessing entry point.
 *
 * Replaces the Rust `preprocess_file` command. Dispatches to per-format
 * parsers running on the main thread (small files) or in a worker
 * (large PDFs / Office docs) — the worker split is added as a follow-up
 * once the basic flow is verified.
 */
import { readFileBytes, readFile, copyFile, listDirectory, createDirectory, fileExists, writeFile } from "../fs/fsa-adapter"
import { isProjectAbsolute } from "../fs/path-utils"

const TEXT_EXT = new Set([
  "md",
  "markdown",
  "mdx",
  "txt",
  "text",
  "log",
  "rst",
  "html",
  "htm",
  "json",
  "yaml",
  "yml",
  "csv",
  "tsv",
  "py",
  "js",
  "ts",
  "tsx",
  "jsx",
  "go",
  "rs",
  "java",
  "c",
  "h",
  "cpp",
  "hpp",
  "css",
  "scss",
  "toml",
])

export async function preprocessFile(absPath: string): Promise<string> {
  const ext = absPath.toLowerCase().split(".").pop() || ""

  if (TEXT_EXT.has(ext)) {
    return readFile(absPath)
  }

  switch (ext) {
    case "pdf":
      return (await import("./pdf")).extractPdfText(absPath)
    case "docx":
      return (await import("./docx")).extractDocxText(absPath)
    case "xlsx":
    case "xls":
    case "ods":
      return (await import("./xlsx")).extractXlsxText(absPath)
    case "pptx":
      return (await import("./pptx")).extractPptxText(absPath)
    default: {
      // Best-effort: try as UTF-8 text.
      try {
        const bytes = await readFileBytes(absPath)
        return new TextDecoder("utf-8", { fatal: false }).decode(bytes)
      } catch {
        return ""
      }
    }
  }
}

export async function copyDirectory(
  source: string,
  destination: string,
): Promise<string[]> {
  if (!isProjectAbsolute(source) || !isProjectAbsolute(destination)) {
    throw new Error("copy_directory requires project-absolute paths")
  }
  const copied: string[] = []
  await createDirectory(destination)
  const items = await listDirectory(source)
  for (const item of items) {
    const dst = `${destination}/${item.name}`
    if (item.isDirectory) {
      const sub = await copyDirectory(item.path, dst)
      copied.push(...sub)
    } else {
      await copyFile(item.path, dst)
      copied.push(dst)
    }
  }
  return copied
}

/**
 * Mirror of the Rust `find_related_wiki_pages` command — used by the
 * source-delete cascade. The actual matching logic lives in
 * `lib/wiki-page-resolver.ts`; this shim walks `wiki/` and feeds it.
 */
export async function findRelatedWikiPages(
  projectPath: string,
  sourceName: string,
): Promise<string[]> {
  const wikiRoot = `${projectPath}/wiki`
  if (!(await fileExists(wikiRoot))) return []
  const out: string[] = []
  const stack = [wikiRoot]
  while (stack.length) {
    const dir = stack.pop()!
    const entries = await listDirectory(dir).catch(() => [])
    for (const e of entries) {
      if (e.isDirectory) {
        stack.push(e.path)
        continue
      }
      if (!e.name.toLowerCase().endsWith(".md")) continue
      try {
        const text = await readFile(e.path)
        if (
          text.includes(sourceName) ||
          text.includes(sourceName.replace(/\.[^.]+$/, ""))
        ) {
          out.push(e.path)
        }
      } catch {
        /* ignore */
      }
    }
  }
  return out
}

/**
 * Bootstrap a fresh project directory layout — mirrors what the
 * Rust `create_project` command does on first run.
 */
export async function scaffoldProject(projectPath: string): Promise<void> {
  for (const sub of [
    "raw",
    "raw/sources",
    "raw/assets",
    "wiki",
    "wiki/entities",
    "wiki/concepts",
    "wiki/sources",
    "wiki/queries",
    "wiki/synthesis",
    "wiki/comparisons",
    ".llm-wiki",
    ".obsidian",
  ]) {
    await createDirectory(`${projectPath}/${sub}`).catch(() => {})
  }
  for (const [rel, body] of Object.entries(SCAFFOLD_FILES)) {
    const p = `${projectPath}/${rel}`
    if (!(await fileExists(p))) await writeFile(p, body)
  }
}

const SCAFFOLD_FILES: Record<string, string> = {
  "purpose.md":
    "# Purpose\n\nDescribe why this wiki exists, the key questions it should answer, and your evolving thesis.\n",
  "schema.md":
    "# Schema\n\nDescribe the structure of this wiki: page types, naming conventions, frontmatter rules.\n",
  "wiki/index.md": "# Index\n\n",
  "wiki/log.md": "# Log\n\n",
  "wiki/overview.md": "# Overview\n\n",
}
