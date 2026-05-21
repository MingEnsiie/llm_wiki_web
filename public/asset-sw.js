/**
 * Asset service worker — bridges synchronous `<img src>` / `<video src>`
 * URLs to bytes that live behind the File System Access API.
 *
 * Protocol:
 *   GET ${origin}/__llmwiki-asset__/<urlencoded-abs-path>
 *
 * The SW can't reach `FileSystemDirectoryHandle`s directly (they live in
 * the page), so we relay each request to the active client via
 * `postMessage` with a request id and wait for a `{ id, ok, bytes, mime }`
 * reply.
 */
const ASSET_PREFIX = "/__llmwiki-asset__/"
const TIMEOUT_MS = 15000

const pending = new Map() // id -> { resolve, reject, timer }

self.addEventListener("install", (event) => {
  self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener("message", (event) => {
  const data = event.data
  if (!data || data.type !== "asset-response") return
  const entry = pending.get(data.id)
  if (!entry) return
  pending.delete(data.id)
  clearTimeout(entry.timer)
  entry.resolve(data)
})

async function pickClient() {
  const clients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  })
  return clients.find((c) => c.focused) || clients[0] || null
}

async function fetchAsset(absPath) {
  const client = await pickClient()
  if (!client) throw new Error("no client available")
  const id = crypto.randomUUID()
  const reply = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error("asset request timed out"))
    }, TIMEOUT_MS)
    pending.set(id, { resolve, reject, timer })
    client.postMessage({ type: "asset-request", id, path: absPath })
  })
  if (!reply.ok) throw new Error(reply.error || "asset read failed")
  return new Response(reply.bytes, {
    status: 200,
    headers: {
      "Content-Type": reply.mime || "application/octet-stream",
      "Cache-Control": "no-store",
    },
  })
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin) return
  if (!url.pathname.startsWith(ASSET_PREFIX)) return
  const encoded = url.pathname.slice(ASSET_PREFIX.length)
  const absPath = decodeURIComponent(encoded)
  event.respondWith(
    fetchAsset(absPath).catch(
      (err) =>
        new Response(`asset error: ${err.message}`, {
          status: 502,
          headers: { "Content-Type": "text/plain" },
        }),
    ),
  )
})
