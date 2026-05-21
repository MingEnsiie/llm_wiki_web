/**
 * Browser shim for `@tauri-apps/api/core`.
 *
 * The Tauri desktop edition exposes Rust commands via `invoke(name, args)`.
 * In the cloud edition we re-route every command to a corresponding
 * browser-native implementation. Unknown commands throw so we notice
 * regressions instead of silently no-op'ing.
 */
import * as fsa from "../fs/fsa-adapter"
import { projectAbsolutePath } from "../fs/path-utils"
import type { FileNode, WikiProject } from "@/types/wiki"
import * as parsers from "../parse"
import * as vector from "../vector/store-idb"
import { extractPdfImages } from "../parse/pdf-images"

type Handler = (args: Record<string, unknown>) => Promise<unknown> | unknown

const handlers: Record<string, Handler> = {
  /* ---------------- fs ---------------- */
  read_file: async ({ path }) => fsa.readFile(path as string),
  write_file: async ({ path, contents }) =>
    fsa.writeFile(path as string, contents as string),
  list_directory: async ({ path }) => {
    const items = await fsa.listDirectory(path as string)
    return items.map((n) => toFileNode(n))
  },
  copy_file: async ({ source, destination }) =>
    fsa.copyFile(source as string, destination as string),
  preprocess_file: async ({ path }) =>
    parsers.preprocessFile(path as string),
  delete_file: async ({ path }) => fsa.deleteFile(path as string),
  create_directory: async ({ path }) =>
    fsa.createDirectory(path as string),
  file_exists: async ({ path }) => fsa.fileExists(path as string),
  read_file_as_base64: async ({ path }) => {
    const bytes = await fsa.readFileBytes(path as string)
    let bin = ""
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    return {
      base64: btoa(bin),
      mimeType: guessMime(path as string),
    }
  },
  copy_directory: async ({ source, destination }) =>
    parsers.copyDirectory(source as string, destination as string),
  find_related_wiki_pages: async ({ projectPath, sourceName }) =>
    parsers.findRelatedWikiPages(
      projectPath as string,
      sourceName as string,
    ),

  /* ---------------- project ---------------- */
  create_project: async ({ name }) => {
    const meta = await fsa.pickProjectDirectory(name as string)
    if (name) {
      meta.name = name as string
      await fsa.saveProjectMeta(meta)
    }
    await parsers.scaffoldProject(projectAbsolutePath(meta.id))
    return projectMetaToRaw(meta)
  },
  open_project: async () => {
    const meta = await fsa.pickProjectDirectory()
    return projectMetaToRaw(meta)
  },

  /* ---------------- vector store ---------------- */
  vector_upsert_chunks: async (args) => vector.upsertChunks(args as never),
  vector_search_chunks: async (args) => vector.searchChunks(args as never),
  vector_delete_page: async (args) => vector.deletePage(args as never),
  vector_count_chunks: async (args) => vector.countChunks(args as never),
  vector_legacy_row_count: async () => 0,
  vector_drop_legacy: async () => {},

  /* ---------------- pdf images ---------------- */
  extract_source_images: async ({ path }) => extractPdfImages(path as string),

  /* ---------------- claude cli (n/a) ---------------- */
  claude_cli_detect: async () => ({ available: false, reason: "browser" }),
  claude_cli_kill: async () => {},
  claude_cli_spawn: async () => {
    throw new Error(
      "Claude CLI is not available in the browser edition. Use a remote API provider.",
    )
  },

  /* ---------------- clip server (replaced by extension) ---------------- */
  clip_server_status: async () => "extension-bridge",

  /* ---------------- url helpers ---------------- */
  // Tauri's convertFileSrc converts a file path to a webview-loadable URL.
  // In the browser, we serve project files via blob URLs — see file-preview.
  plugin_opener_open_url: async ({ url }) => {
    window.open(url as string, "_blank", "noopener,noreferrer")
  },
}

export async function invoke<T = unknown>(
  cmd: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const handler = handlers[cmd]
  if (!handler) {
    throw new Error(`[invoke] Unknown command in browser edition: ${cmd}`)
  }
  return (await handler(args)) as T
}

/**
 * Tauri's `convertFileSrc` returns a webview URL pointing to a local
 * file. In the browser we cannot do that synchronously — callers must
 * use `getBlobUrl` (async) instead. We return the same string so
 * markdown/img tags fall back to a placeholder asset resolver.
 */
export function convertFileSrc(path: string): string {
  // Same-origin URL handled by /public/asset-sw.js, which relays the
  // request to the active page where FSA bytes can be read.
  return `/__llmwiki-asset__/${encodeURIComponent(path)}`
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function toFileNode(n: fsa.RawFileNode): FileNode {
  return {
    name: n.name,
    path: n.path,
    isDirectory: n.isDirectory,
    size: n.size,
    modified: n.modified,
    children: undefined,
  } as unknown as FileNode
}

function projectMetaToRaw(meta: fsa.FsaProjectMeta): WikiProject {
  return {
    id: meta.id,
    name: meta.name,
    path: projectAbsolutePath(meta.id),
  }
}

function guessMime(path: string): string {
  const ext = path.toLowerCase().split(".").pop() || ""
  switch (ext) {
    case "png":
      return "image/png"
    case "jpg":
    case "jpeg":
      return "image/jpeg"
    case "gif":
      return "image/gif"
    case "webp":
      return "image/webp"
    case "svg":
      return "image/svg+xml"
    case "pdf":
      return "application/pdf"
    case "md":
      return "text/markdown"
    case "txt":
      return "text/plain"
    case "json":
      return "application/json"
    default:
      return "application/octet-stream"
  }
}
