/**
 * Page-side counterpart to /public/asset-sw.js.
 *
 * Registers the asset service worker and answers `asset-request` messages
 * by reading bytes through the FSA adapter.
 */
import { readFileBytes } from "./fsa-adapter"

const SW_URL = "/asset-sw.js"

export const ASSET_URL_PREFIX = "/__llmwiki-asset__/"

function guessMime(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? ""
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
    case "bmp":
      return "image/bmp"
    case "ico":
      return "image/x-icon"
    case "mp4":
      return "video/mp4"
    case "webm":
      return "video/webm"
    case "mov":
      return "video/quicktime"
    case "mp3":
      return "audio/mpeg"
    case "wav":
      return "audio/wav"
    case "ogg":
      return "audio/ogg"
    case "pdf":
      return "application/pdf"
    case "json":
      return "application/json"
    case "txt":
    case "md":
      return "text/plain; charset=utf-8"
    default:
      return "application/octet-stream"
  }
}

let registered = false

export async function registerAssetServiceWorker(): Promise<void> {
  if (registered) return
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return
  }
  try {
    await navigator.serviceWorker.register(SW_URL, { scope: "/" })
    navigator.serviceWorker.addEventListener("message", handleMessage)
    registered = true
  } catch (err) {
    console.warn("[asset-sw] registration failed", err)
  }
}

async function handleMessage(event: MessageEvent): Promise<void> {
  const data = event.data as
    | { type: "asset-request"; id: string; path: string }
    | undefined
  if (!data || data.type !== "asset-request") return
  const sw = navigator.serviceWorker.controller
  if (!sw) return
  try {
    const bytes = await readFileBytes(data.path)
    sw.postMessage(
      {
        type: "asset-response",
        id: data.id,
        ok: true,
        bytes: bytes.buffer,
        mime: guessMime(data.path),
      },
      [bytes.buffer as ArrayBuffer],
    )
  } catch (err) {
    sw.postMessage({
      type: "asset-response",
      id: data.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

/** Synthesize the same-origin asset URL `convertFileSrc` should return. */
export function assetUrlFor(absPath: string): string {
  return `${ASSET_URL_PREFIX}${encodeURIComponent(absPath)}`
}
