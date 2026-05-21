// Type shims for browser-only modules without first-class TS types.

declare module "mammoth/mammoth.browser" {
  const mod: typeof import("mammoth")
  export default mod
}

declare module "pdfjs-dist/build/pdf.worker.mjs?url" {
  const url: string
  export default url
}

declare module "*?worker" {
  const Ctor: new () => Worker
  export default Ctor
}

declare module "*?worker&inline" {
  const Ctor: new () => Worker
  export default Ctor
}

// File System Access API permission descriptor.
interface FileSystemHandlePermissionDescriptor {
  mode?: "read" | "readwrite"
}

// Augment FileSystemHandle to include permission queries (Chromium).
interface FileSystemHandle {
  queryPermission?(
    descriptor?: FileSystemHandlePermissionDescriptor,
  ): Promise<PermissionState>
  requestPermission?(
    descriptor?: FileSystemHandlePermissionDescriptor,
  ): Promise<PermissionState>
}
