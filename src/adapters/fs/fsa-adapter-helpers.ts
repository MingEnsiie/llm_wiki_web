/**
 * Auxiliary helpers used by the dialog shim. Kept separate so the main
 * fsa-adapter module doesn't pull in transient-bucket code.
 */
import {
  type FsaProjectMeta,
  saveProjectMeta,
  loadProjectMeta,
} from "./fsa-adapter"
import { kv } from "../store/idb-store"
import { projectAbsolutePath } from "./path-utils"

const TRANSIENT_PROJECT_ID = "__transient__"

export async function pickProjectDirectoryFromHandle(
  handle: FileSystemDirectoryHandle,
): Promise<FsaProjectMeta> {
  const id = crypto.randomUUID()
  const meta: FsaProjectMeta = {
    id,
    name: handle.name,
    displayPath: handle.name,
    handle,
    createdAt: Date.now(),
    lastOpened: Date.now(),
  }
  await saveProjectMeta(meta)
  return meta
}

/**
 * Drop file handles obtained via `showOpenFilePicker` into a synthetic
 * project bucket so existing code can reference them by absolute path.
 *
 * Files are kept in IndexedDB by name; the upstream code reads bytes
 * via `read_file` / `read_file_as_base64`.
 */
export async function stashTransientFiles(
  handles: FileSystemFileHandle[],
): Promise<string[]> {
  const files: File[] = []
  for (const h of handles) files.push(await h.getFile())
  return stashTransientFilesFromBlobs(files)
}

export async function stashTransientFilesFromBlobs(
  files: File[],
): Promise<string[]> {
  // Reuse a single transient project so all uploads share a root.
  let meta = await loadProjectMeta(TRANSIENT_PROJECT_ID)
  if (!meta) {
    meta = {
      id: TRANSIENT_PROJECT_ID,
      name: "__transient__",
      displayPath: "(transient uploads)",
      // dummy handle — never used; we store files in kv instead
      handle: undefined as unknown as FileSystemDirectoryHandle,
      createdAt: Date.now(),
      lastOpened: Date.now(),
    }
    await saveProjectMeta(meta)
  }
  const paths: string[] = []
  for (const f of files) {
    const id = crypto.randomUUID()
    const rel = `uploads/${id}_${sanitizeName(f.name)}`
    const buf = new Uint8Array(await f.arrayBuffer())
    await kv.set(`transient:${rel}`, { name: f.name, bytes: buf })
    paths.push(projectAbsolutePath(TRANSIENT_PROJECT_ID, rel))
  }
  return paths
}

function sanitizeName(s: string): string {
  return s.replace(/[^a-zA-Z0-9._-]+/g, "_")
}
