// Re-export browser fetch as the plugin-http drop-in.
export { getHttpFetch } from "../http/fetch-adapter"

// `@tauri-apps/plugin-http` exports a named `fetch` that mirrors
// `globalThis.fetch`. Provide the same name so consumers that import
// `{ fetch }` from the plugin work unmodified.
import { getHttpFetch } from "../http/fetch-adapter"
export const fetch: typeof globalThis.fetch = (input, init) =>
  getHttpFetch().then((f) => f(input as RequestInfo, init))
