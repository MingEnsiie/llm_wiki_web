import {
  readFile,
  writeFile,
  fileExists,
  createDirectory,
} from "@/commands/fs"
import { useWikiStore } from "@/stores/wiki-store"
import type { Annotation } from "@/types/study"

export async function sourceHash(absPath: string): Promise<string> {
  const buf = new TextEncoder().encode(absPath)
  const digest = await crypto.subtle.digest("SHA-256", buf)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

function projectRoot(): string {
  const project = useWikiStore.getState().project
  if (!project) throw new Error("no project open")
  return project.path
}

async function annotationsFile(absPath: string): Promise<string> {
  const root = projectRoot()
  const hash = await sourceHash(absPath)
  return `${root}/.llm-wiki/annotations/${hash}.jsonl`
}

async function ensureDir(filePath: string): Promise<void> {
  const dir = filePath.slice(0, filePath.lastIndexOf("/"))
  await createDirectory(dir)
}

export async function loadAnnotations(absPath: string): Promise<Annotation[]> {
  const file = await annotationsFile(absPath)
  if (!(await fileExists(file))) return []
  const raw = await readFile(file)
  const out: Annotation[] = []
  for (const line of raw.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed) continue
    try {
      out.push(JSON.parse(trimmed) as Annotation)
    } catch {
      // skip malformed lines
    }
  }
  return out
}

export async function appendAnnotation(
  absPath: string,
  ann: Annotation,
): Promise<void> {
  const existing = await loadAnnotations(absPath)
  if (existing.some((a) => a.id === ann.id)) return
  const file = await annotationsFile(absPath)
  await ensureDir(file)
  const next = [...existing, ann]
    .map((a) => JSON.stringify(a))
    .join("\n")
  await writeFile(file, next + "\n")
}

export async function deleteAnnotation(
  absPath: string,
  id: string,
): Promise<void> {
  const existing = await loadAnnotations(absPath)
  const filtered = existing.filter((a) => a.id !== id)
  if (filtered.length === existing.length) return
  const file = await annotationsFile(absPath)
  await ensureDir(file)
  const next = filtered.map((a) => JSON.stringify(a)).join("\n")
  await writeFile(file, next ? next + "\n" : "")
}
