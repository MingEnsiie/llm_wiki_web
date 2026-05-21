/**
 * Announce the Web App to any installed Chrome Extension that listens
 * via `externally_connectable`. Called once on app startup. Safe to
 * call when no extension is installed — the message simply fails.
 */
const EXT_IDS_KEY = "settings:extension-ids"

export async function announceToExtension(): Promise<void> {
  const ext = (
    globalThis as {
      chrome?: { runtime?: { sendMessage?: (id: string, msg: unknown, cb: (resp: unknown) => void) => void } }
    }
  ).chrome
  if (!ext?.runtime?.sendMessage) return
  const ids = await getKnownExtensionIds()
  for (const id of ids) {
    try {
      await new Promise<void>((resolve) => {
        ext.runtime!.sendMessage!(id, { type: "llm-wiki-hello" }, () => resolve())
      })
    } catch {
      /* ignore */
    }
  }
}

async function getKnownExtensionIds(): Promise<string[]> {
  const { kv } = await import("../store/idb-store")
  const list = (await kv.get<string[]>(EXT_IDS_KEY)) ?? []
  return list
}

export async function registerExtensionId(id: string): Promise<void> {
  const { kv } = await import("../store/idb-store")
  const ids = (await kv.get<string[]>(EXT_IDS_KEY)) ?? []
  if (!ids.includes(id)) {
    ids.push(id)
    await kv.set(EXT_IDS_KEY, ids)
  }
}
