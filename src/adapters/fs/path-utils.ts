/**
 * Path helpers used by the FSA adapter.
 *
 * In the cloud edition every "path" is *relative* to a root
 * `FileSystemDirectoryHandle` chosen by the user. We still expose
 * absolute-looking strings (`/foo/bar`, `C:\\foo\\bar`) to keep the
 * upstream business code unchanged — at the adapter boundary we
 * normalize them back to a POSIX relative segment list.
 */

export interface ProjectRoot {
  /** Stable id used in IndexedDB to look up the directory handle. */
  id: string
  /** Display path; for FSA this is the directory name. */
  displayPath: string
}

const PROJECT_PREFIX = "/__llmwiki__/"

/**
 * Encode a project id into a synthetic "absolute" path that the
 * upstream business code can pass around freely. The adapter strips
 * this prefix before resolving against the FSA root.
 */
export function projectAbsolutePath(projectId: string, relative = ""): string {
  const rel = relative.replace(/\\/g, "/").replace(/^\/+/, "")
  return rel ? `${PROJECT_PREFIX}${projectId}/${rel}` : `${PROJECT_PREFIX}${projectId}`
}

export function isProjectAbsolute(path: string): boolean {
  return path.startsWith(PROJECT_PREFIX)
}

export function splitProjectAbsolute(
  path: string,
): { projectId: string; segments: string[] } | null {
  if (!isProjectAbsolute(path)) return null
  const rest = path.slice(PROJECT_PREFIX.length)
  const slash = rest.indexOf("/")
  if (slash === -1) return { projectId: rest, segments: [] }
  const projectId = rest.slice(0, slash)
  const tail = rest.slice(slash + 1)
  return { projectId, segments: splitSegments(tail) }
}

export function splitSegments(rel: string): string[] {
  return rel
    .replace(/\\/g, "/")
    .split("/")
    .filter((s) => s.length > 0 && s !== ".")
}

export function joinSegments(segments: string[]): string {
  return segments.join("/")
}
