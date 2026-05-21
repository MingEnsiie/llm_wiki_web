/**
 * `@tauri-apps/plugin-opener` shim — opens a URL in a new tab.
 */
export async function openUrl(url: string): Promise<void> {
  window.open(url, "_blank", "noopener,noreferrer")
}

export async function openPath(path: string): Promise<void> {
  // Browser cannot reveal a file in the OS file manager. Best effort:
  // copy to clipboard so the user can locate it manually.
  try {
    await navigator.clipboard.writeText(path)
  } catch {
    /* ignore */
  }
}

export async function revealItemInDir(path: string): Promise<void> {
  return openPath(path)
}
