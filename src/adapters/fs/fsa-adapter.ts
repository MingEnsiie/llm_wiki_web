/**
 * File System Access API adapter — replaces the Tauri `commands::fs`
 * Rust module for the cloud edition.
 *
 * Design:
 *   - One `FileSystemDirectoryHandle` per *project*. The upstream
 *     business code keeps using the synthetic absolute path
 *     `/__llmwiki__/{projectId}/relative/path` (see path-utils).
 *   - Handles are persisted in IndexedDB across reloads. A user gesture
 *     is required to re-grant permission on the next visit.
 */
import { isProjectAbsolute, splitProjectAbsolute } from "./path-utils"
import { kv } from "../store/idb-store"

const TRANSIENT_PROJECT_ID = "__transient__"

interface TransientEntry {
  name: string
  bytes: Uint8Array
}

function transientKey(segments: string[]): string {
  return `transient:${segments.join("/")}`
}

async function readTransient(segments: string[]): Promise<TransientEntry | null> {
  return (await kv.get<TransientEntry>(transientKey(segments))) ?? null
}

async function writeTransient(
  segments: string[],
  data: Uint8Array,
  name?: string,
): Promise<void> {
  await kv.set(transientKey(segments), {
    name: name ?? segments[segments.length - 1] ?? "",
    bytes: data,
  })
}

function isTransientPath(absPath: string): boolean {
  const split = splitProjectAbsolute(absPath)
  return !!split && split.projectId === TRANSIENT_PROJECT_ID
}

export interface FsaProjectMeta {
  id: string
  name: string
  /** Last known display string (`directoryHandle.name`). */
  displayPath: string
  /** Persisted across reloads via structured clone. */
  handle: FileSystemDirectoryHandle
  createdAt: number
  lastOpened: number
}

const HANDLE_PREFIX = "fsa:project:"

/* ------------------------------------------------------------------ */
/* Permission helpers                                                  */
/* ------------------------------------------------------------------ */

export async function ensurePermission(
  handle: FileSystemHandle,
  mode: "read" | "readwrite" = "readwrite",
): Promise<boolean> {
  const opts: FileSystemHandlePermissionDescriptor = { mode }
  if (!handle.queryPermission || !handle.requestPermission) return true
  const current = await handle.queryPermission(opts)
  if (current === "granted") return true
  const next = await handle.requestPermission(opts)
  return next === "granted"
}

/* ------------------------------------------------------------------ */
/* Project lifecycle                                                   */
/* ------------------------------------------------------------------ */

function projectKey(id: string): string {
  return `${HANDLE_PREFIX}${id}`
}

export async function loadProjectMeta(
  id: string,
): Promise<FsaProjectMeta | null> {
  return (await kv.get<FsaProjectMeta>(projectKey(id))) ?? null
}

export async function saveProjectMeta(meta: FsaProjectMeta): Promise<void> {
  await kv.set(projectKey(meta.id), meta)
}

export async function deleteProjectMeta(id: string): Promise<void> {
  await kv.del(projectKey(id))
}

export async function listProjectMetas(): Promise<FsaProjectMeta[]> {
  const all = await kv.entries()
  return all
    .filter(([k]) => k.startsWith(HANDLE_PREFIX))
    .map(([, v]) => v as FsaProjectMeta)
    .sort((a, b) => b.lastOpened - a.lastOpened)
}

/**
 * Show the OS folder picker and return a fresh project meta.
 */
export async function pickProjectDirectory(
  suggestedName?: string,
): Promise<FsaProjectMeta> {
  if (!("showDirectoryPicker" in window)) {
    throw new Error(
      "Your browser does not support the File System Access API. " +
        "Please use Chrome/Edge/Brave/Arc.",
    )
  }
  // @ts-expect-error showDirectoryPicker not yet typed in default lib.
  const handle: FileSystemDirectoryHandle = await window.showDirectoryPicker({
    id: "llm-wiki-cloud-project",
    mode: "readwrite",
    startIn: "documents",
  })
  await ensurePermission(handle, "readwrite")
  const id = crypto.randomUUID()
  const name = suggestedName?.trim() || handle.name
  const meta: FsaProjectMeta = {
    id,
    name,
    displayPath: handle.name,
    handle,
    createdAt: Date.now(),
    lastOpened: Date.now(),
  }
  await saveProjectMeta(meta)
  return meta
}

/* ------------------------------------------------------------------ */
/* Path resolution                                                     */
/* ------------------------------------------------------------------ */

interface ResolvedPath {
  meta: FsaProjectMeta
  segments: string[]
}

async function resolvePath(absPath: string): Promise<ResolvedPath> {
  if (!isProjectAbsolute(absPath)) {
    throw new Error(
      `Path is not a project path: ${absPath}. The cloud edition only ` +
        `supports paths under /__llmwiki__/{projectId}/.`,
    )
  }
  const split = splitProjectAbsolute(absPath)!
  const meta = await loadProjectMeta(split.projectId)
  if (!meta) throw new Error(`Project not found: ${split.projectId}`)
  await ensurePermission(meta.handle, "readwrite")
  return { meta, segments: split.segments }
}

async function getDirHandle(
  root: FileSystemDirectoryHandle,
  segments: string[],
  create: boolean,
): Promise<FileSystemDirectoryHandle> {
  let dir = root
  for (const seg of segments) {
    dir = await dir.getDirectoryHandle(seg, { create })
  }
  return dir
}

async function getFileHandle(
  root: FileSystemDirectoryHandle,
  segments: string[],
  create: boolean,
): Promise<FileSystemFileHandle> {
  if (segments.length === 0) throw new Error("Empty file path")
  const dirSegs = segments.slice(0, -1)
  const dir = await getDirHandle(root, dirSegs, create)
  return dir.getFileHandle(segments[segments.length - 1], { create })
}

/* ------------------------------------------------------------------ */
/* File operations                                                     */
/* ------------------------------------------------------------------ */

export async function readFile(absPath: string): Promise<string> {
  if (isTransientPath(absPath)) {
    const segs = splitProjectAbsolute(absPath)!.segments
    const entry = await readTransient(segs)
    if (!entry) throw new Error(`Transient file not found: ${absPath}`)
    return new TextDecoder().decode(entry.bytes)
  }
  const { meta, segments } = await resolvePath(absPath)
  const fh = await getFileHandle(meta.handle, segments, false)
  const file = await fh.getFile()
  return file.text()
}

export async function writeFile(
  absPath: string,
  contents: string,
): Promise<void> {
  if (isTransientPath(absPath)) {
    const segs = splitProjectAbsolute(absPath)!.segments
    await writeTransient(segs, new TextEncoder().encode(contents))
    return
  }
  const { meta, segments } = await resolvePath(absPath)
  const fh = await getFileHandle(meta.handle, segments, true)
  const ws = await (fh as unknown as { createWritable: () => Promise<FileSystemWritableFileStream> }).createWritable()
  await ws.write(contents)
  await ws.close()
}

export async function fileExists(absPath: string): Promise<boolean> {
  if (isTransientPath(absPath)) {
    const segs = splitProjectAbsolute(absPath)!.segments
    return (await readTransient(segs)) != null
  }
  try {
    const { meta, segments } = await resolvePath(absPath)
    if (segments.length === 0) return true
    const dirSegs = segments.slice(0, -1)
    const last = segments[segments.length - 1]
    const dir = await getDirHandle(meta.handle, dirSegs, false)
    try {
      await dir.getFileHandle(last)
      return true
    } catch {
      try {
        await dir.getDirectoryHandle(last)
        return true
      } catch {
        return false
      }
    }
  } catch {
    return false
  }
}

export async function createDirectory(absPath: string): Promise<void> {
  const { meta, segments } = await resolvePath(absPath)
  await getDirHandle(meta.handle, segments, true)
}

export async function deleteFile(absPath: string): Promise<void> {
  if (isTransientPath(absPath)) {
    const segs = splitProjectAbsolute(absPath)!.segments
    await kv.del(transientKey(segs))
    return
  }
  const { meta, segments } = await resolvePath(absPath)
  if (segments.length === 0) throw new Error("Refusing to delete root")
  const parent = await getDirHandle(meta.handle, segments.slice(0, -1), false)
  await parent.removeEntry(segments[segments.length - 1], { recursive: true })
}

export async function copyFile(src: string, dst: string): Promise<void> {
  const data = await readFileBytes(src)
  await writeFileBytes(dst, data)
}

export async function readFileBytes(absPath: string): Promise<Uint8Array> {
  if (isTransientPath(absPath)) {
    const segs = splitProjectAbsolute(absPath)!.segments
    const entry = await readTransient(segs)
    if (!entry) throw new Error(`Transient file not found: ${absPath}`)
    return entry.bytes
  }
  const { meta, segments } = await resolvePath(absPath)
  const fh = await getFileHandle(meta.handle, segments, false)
  const file = await fh.getFile()
  return new Uint8Array(await file.arrayBuffer())
}

export async function writeFileBytes(
  absPath: string,
  data: Uint8Array,
): Promise<void> {
  if (isTransientPath(absPath)) {
    const segs = splitProjectAbsolute(absPath)!.segments
    await writeTransient(segs, data)
    return
  }
  const { meta, segments } = await resolvePath(absPath)
  const fh = await getFileHandle(meta.handle, segments, true)
  const ws = await (fh as unknown as { createWritable: () => Promise<FileSystemWritableFileStream> }).createWritable()
  // Copy into a fresh ArrayBuffer to satisfy strict typing.
  const blob = new Blob([new Uint8Array(data).buffer as ArrayBuffer])
  await ws.write(blob)
  await ws.close()
}

/* ------------------------------------------------------------------ */
/* Listing                                                             */
/* ------------------------------------------------------------------ */

export interface RawFileNode {
  name: string
  path: string
  isDirectory: boolean
  size?: number
  modified?: number
  children?: RawFileNode[]
}

export async function listDirectory(absPath: string): Promise<RawFileNode[]> {
  const { meta, segments } = await resolvePath(absPath)
  const dir = await getDirHandle(meta.handle, segments, false)
  const out: RawFileNode[] = []
  const entriesIter = (dir as unknown as { entries: () => AsyncIterableIterator<[string, FileSystemHandle]> }).entries()
  for await (const [name, handle] of entriesIter) {
    const isDir = handle.kind === "directory"
    let size: number | undefined
    let modified: number | undefined
    if (!isDir) {
      try {
        const file = await (handle as FileSystemFileHandle).getFile()
        size = file.size
        modified = file.lastModified
      } catch {
        /* ignore */
      }
    }
    out.push({
      name,
      path: `${absPath}/${name}`,
      isDirectory: isDir,
      size,
      modified,
    })
  }
  out.sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
    return a.name.localeCompare(b.name)
  })
  return out
}
