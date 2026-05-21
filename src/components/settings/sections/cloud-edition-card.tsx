/**
 * Cloud-edition specific settings: Chrome Extension ID registration
 * and FSA folder reauthorization. Embedded in the About section.
 */
import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { useWikiStore } from "@/stores/wiki-store"
import {
  registerExtensionId,
  announceToExtension,
} from "@/adapters/clip/extension-bridge"
import {
  ensurePermission,
  loadProjectMeta,
} from "@/adapters/fs/fsa-adapter"
import { kv } from "@/adapters/store/idb-store"

const EXT_IDS_KEY = "settings:extension-ids"

export function CloudEditionCard() {
  const project = useWikiStore((s) => s.project)
  const [extId, setExtId] = useState("")
  const [knownIds, setKnownIds] = useState<string[]>([])
  const [reauthMsg, setReauthMsg] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const ids = (await kv.get<string[]>(EXT_IDS_KEY)) ?? []
    setKnownIds(ids)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const handleAddId = useCallback(async () => {
    const id = extId.trim()
    if (!id) return
    await registerExtensionId(id)
    setExtId("")
    await refresh()
    void announceToExtension()
  }, [extId, refresh])

  const handleRemoveId = useCallback(
    async (id: string) => {
      const ids = (await kv.get<string[]>(EXT_IDS_KEY)) ?? []
      await kv.set(
        EXT_IDS_KEY,
        ids.filter((x) => x !== id),
      )
      await refresh()
    },
    [refresh],
  )

  const handleReauth = useCallback(async () => {
    if (!project?.id) {
      setReauthMsg("No project is open.")
      return
    }
    setReauthMsg(null)
    const projectId = extractProjectId(project.path) ?? project.id
    const meta = await loadProjectMeta(projectId)
    if (!meta?.handle) {
      setReauthMsg("This project has no folder handle stored. Reopen it.")
      return
    }
    try {
      const ok = await ensurePermission(meta.handle, "readwrite")
      setReauthMsg(
        ok ? "Folder access granted." : "Permission denied — try again.",
      )
    } catch (err) {
      setReauthMsg(
        err instanceof Error ? err.message : "Reauthorization failed.",
      )
    }
  }, [project])

  return (
    <div className="space-y-4 rounded-md border p-4">
      <div>
        <div className="text-sm font-medium">Cloud Edition</div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Browser-only settings that have no equivalent in the desktop build.
        </p>
      </div>

      {/* Folder reauthorization */}
      <div className="space-y-2">
        <div className="text-xs font-medium">Folder access</div>
        <p className="text-xs text-muted-foreground">
          Browsers require user-gesture-driven re-grant of folder permission
          on each visit. If files fail to load, click below.
        </p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleReauth}>
            Reauthorize current folder
          </Button>
          {reauthMsg && (
            <span className="text-xs text-muted-foreground">{reauthMsg}</span>
          )}
        </div>
      </div>

      {/* Extension id registration */}
      <div className="space-y-2">
        <div className="text-xs font-medium">Web Clipper extension</div>
        <p className="text-xs text-muted-foreground">
          Paste the Chrome extension ID (from chrome://extensions) so this
          page can authenticate clip messages from the browser extension.
        </p>
        <div className="flex items-center gap-2">
          <input
            value={extId}
            onChange={(e) => setExtId(e.target.value)}
            placeholder="abcdefghijklmnopabcdefghijklmnop"
            className="h-8 flex-1 rounded border bg-background px-2 font-mono text-xs"
          />
          <Button size="sm" onClick={handleAddId} disabled={!extId.trim()}>
            Add
          </Button>
        </div>
        {knownIds.length > 0 && (
          <ul className="mt-1 space-y-1">
            {knownIds.map((id) => (
              <li
                key={id}
                className="flex items-center justify-between gap-2 rounded border px-2 py-1 font-mono text-xs"
              >
                <span className="truncate">{id}</span>
                <button
                  onClick={() => handleRemoveId(id)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function extractProjectId(path: string): string | null {
  const m = path.match(/^\/__llmwiki__\/([^/]+)/)
  return m ? m[1] : null
}
