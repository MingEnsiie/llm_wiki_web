/**
 * Browser shim for `@tauri-apps/plugin-dialog`.
 *
 * The desktop edition opens a native open/save dialog. In the cloud
 * edition we map onto the File System Access API (Chromium-only) and
 * fall back to a hidden `<input type=file>` for older browsers.
 */
export interface OpenDialogOptions {
  multiple?: boolean
  directory?: boolean
  filters?: { name: string; extensions: string[] }[]
  defaultPath?: string
  title?: string
}

export async function open(
  options: OpenDialogOptions = {},
): Promise<string | string[] | null> {
  if (options.directory) {
    if (!("showDirectoryPicker" in window)) {
      throw new Error("Directory picker not supported")
    }
    // @ts-expect-error not yet typed
    const handle = await window.showDirectoryPicker({ mode: "readwrite" })
    // We register the handle and return the synthetic project path.
    const { pickProjectDirectoryFromHandle } = await import("../fs/fsa-adapter-helpers")
    const meta = await pickProjectDirectoryFromHandle(handle)
    const { projectAbsolutePath } = await import("../fs/path-utils")
    return projectAbsolutePath(meta.id)
  }

  // File picker via FSA.
  if ("showOpenFilePicker" in window) {
    try {
      const accept: Record<string, string[]> = {}
      for (const f of options.filters ?? []) {
        accept[f.name] = f.extensions.map((e) => `.${e}`)
      }
      // @ts-expect-error not yet typed
      const handles: FileSystemFileHandle[] = await window.showOpenFilePicker({
        multiple: options.multiple ?? false,
        types: Object.keys(accept).length
          ? [{ description: "Files", accept }]
          : undefined,
      })
      // FSA returns handles, not paths. We stash files into a temporary
      // project bucket and return synthetic absolute paths.
      const { stashTransientFiles } = await import("../fs/fsa-adapter-helpers")
      const paths = await stashTransientFiles(handles)
      return options.multiple ? paths : (paths[0] ?? null)
    } catch (e) {
      if ((e as Error).name === "AbortError") return null
      throw e
    }
  }

  // Fallback: <input type=file>
  return await fallbackInputPicker(options)
}

export async function save(_options: OpenDialogOptions = {}): Promise<string | null> {
  if ("showSaveFilePicker" in window) {
    try {
      // @ts-expect-error not typed
      const handle: FileSystemFileHandle = await window.showSaveFilePicker()
      const { stashTransientFiles } = await import("../fs/fsa-adapter-helpers")
      const [p] = await stashTransientFiles([handle])
      return p
    } catch (e) {
      if ((e as Error).name === "AbortError") return null
      throw e
    }
  }
  return null
}

export async function message(msg: string, _opts?: unknown): Promise<void> {
  window.alert(msg)
}

export async function ask(msg: string): Promise<boolean> {
  return window.confirm(msg)
}

export async function confirm(msg: string): Promise<boolean> {
  return window.confirm(msg)
}

async function fallbackInputPicker(
  options: OpenDialogOptions,
): Promise<string | string[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input")
    input.type = "file"
    input.multiple = options.multiple ?? false
    if (options.filters?.length) {
      input.accept = options.filters
        .flatMap((f) => f.extensions.map((e) => `.${e}`))
        .join(",")
    }
    input.onchange = async () => {
      const files = input.files ? Array.from(input.files) : []
      if (files.length === 0) return resolve(null)
      const { stashTransientFilesFromBlobs } = await import(
        "../fs/fsa-adapter-helpers"
      )
      const paths = await stashTransientFilesFromBlobs(files)
      resolve(options.multiple ? paths : paths[0])
    }
    input.click()
  })
}
