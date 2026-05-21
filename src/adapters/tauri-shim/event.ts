/**
 * Browser shim for `@tauri-apps/api/event`.
 *
 * Tauri's event bus delivers messages from the Rust side. In the
 * browser edition we use a BroadcastChannel-backed bus so any worker
 * or component can publish events. Currently consumed by:
 *   - claude-cli-transport.ts (deleted; the shim returns no events)
 *   - clip-watcher.ts (replaced)
 */
export type UnlistenFn = () => void

type Listener<T = unknown> = (event: { payload: T; event: string }) => void

const bus = new EventTarget()

export async function listen<T = unknown>(
  event: string,
  cb: Listener<T>,
): Promise<UnlistenFn> {
  const handler = (e: Event) => {
    const ce = e as CustomEvent<T>
    cb({ event, payload: ce.detail })
  }
  bus.addEventListener(event, handler)
  return () => bus.removeEventListener(event, handler)
}

export async function emit(event: string, payload: unknown): Promise<void> {
  bus.dispatchEvent(new CustomEvent(event, { detail: payload }))
}

export async function once<T = unknown>(
  event: string,
  cb: Listener<T>,
): Promise<UnlistenFn> {
  const un = await listen<T>(event, (e) => {
    un()
    cb(e)
  })
  return un
}
