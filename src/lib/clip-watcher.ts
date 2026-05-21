/**
 * Browser-edition clip watcher.
 *
 * Listens for clips pushed by the Chrome Extension via
 * `chrome.runtime.onMessageExternal` (preferred) or via a
 * BroadcastChannel("llm-wiki-clip") fallback.
 */
import { useWikiStore } from "@/stores/wiki-store"
import { enqueueIngest } from "./ingest-queue"
import { listDirectory, writeFile, createDirectory } from "@/commands/fs"
import { applyActiveCourse, serializeFrontmatter } from "@/lib/source-frontmatter"
import { hasUsableLlm } from "@/lib/has-usable-llm"

let started = false
let bc: BroadcastChannel | null = null

interface ClipPayload {
  title: string
  url: string
  content: string
  projectPath?: string
}

export function startClipWatcher() {
  if (started) return
  started = true

  const ext = (globalThis as { chrome?: { runtime?: { onMessageExternal?: { addListener: (cb: (msg: unknown, sender: unknown, send: (resp: unknown) => void) => boolean | void) => void } } } }).chrome
  if (ext?.runtime?.onMessageExternal) {
    ext.runtime.onMessageExternal.addListener((rawMsg, _sender, sendResponse) => {
      const msg = rawMsg as { type?: string; clip?: ClipPayload }
      if (msg?.type === "llm-wiki-clip" && msg.clip) {
        handleClip(msg.clip)
          .then(() => sendResponse({ ok: true }))
          .catch((err) => sendResponse({ ok: false, error: String(err) }))
        return true
      }
      if (msg?.type === "llm-wiki-status") {
        const project = useWikiStore.getState().project
        sendResponse({
          ok: true,
          project: project ? { id: project.id, name: project.name } : null,
        })
      }
      return false
    })
  }

  try {
    bc = new BroadcastChannel("llm-wiki-clip")
    bc.onmessage = (e) => {
      const data = e.data as { type: string; clip?: ClipPayload }
      if (data?.type === "clip" && data.clip) {
        handleClip(data.clip).catch(console.error)
      }
    }
  } catch {
    /* unsupported */
  }
}

export function stopClipWatcher() {
  if (bc) {
    bc.close()
    bc = null
  }
  started = false
}

async function handleClip(clip: ClipPayload): Promise<void> {
  const store = useWikiStore.getState()
  const project = store.project
  if (!project) throw new Error("No active project")
  const sanitizedTitle = (clip.title || "untitled")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .slice(0, 80)
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const filename = `${stamp}_${sanitizedTitle}.md`
  const dir = `${project.path}/raw/web-clips`
  await createDirectory(dir).catch(() => {})
  const filePath = `${dir}/${filename}`
  const fm = applyActiveCourse({
    title: clip.title || "",
    url: clip.url || "",
    clipped_at: new Date().toISOString(),
  })
  const body = serializeFrontmatter(fm) + "\n" + (clip.content || "")
  await writeFile(filePath, body)

  try {
    const tree = await listDirectory(project.path)
    store.setFileTree(tree)
  } catch {
    /* ignore */
  }

  if (hasUsableLlm(store.llmConfig)) {
    enqueueIngest(project.id, filePath).catch((err) => {
      console.error("Failed to enqueue web clip:", err)
    })
  }
}
