/**
 * Browser fetch adapter — replaces `@tauri-apps/plugin-http`.
 *
 * Strategy:
 *   1. Default: use the platform `fetch`. Most modern LLM providers
 *      support CORS for browser calls; users supply their own keys.
 *   2. Optional override: a user-configured "proxy URL" rewritten in
 *      front of every outbound request. Useful for endpoints that
 *      don't expose CORS (e.g. some on-prem gateways).
 *   3. Tests: `globalThis.fetch` is provided by jsdom or polyfilled.
 */
import { kv } from "../store/idb-store"

const PROXY_KV_KEY = "settings:http-proxy-url"

let proxyUrlCache: string | null | undefined

async function getProxyUrl(): Promise<string | null> {
  if (proxyUrlCache !== undefined) return proxyUrlCache
  proxyUrlCache = (await kv.get<string>(PROXY_KV_KEY)) ?? null
  return proxyUrlCache
}

export async function setHttpProxy(url: string | null): Promise<void> {
  proxyUrlCache = url
  if (url) await kv.set(PROXY_KV_KEY, url)
  else await kv.del(PROXY_KV_KEY)
}

/**
 * Returns a fetch function suitable for both production and tests.
 * Mirrors the shape of `tauri-fetch.ts/getHttpFetch`.
 */
export function getHttpFetch(): Promise<typeof globalThis.fetch> {
  const wrapped: typeof globalThis.fetch = async (input, init) => {
    const proxy = await getProxyUrl()
    if (proxy && typeof input === "string" && /^https?:/i.test(input)) {
      const u = new URL(proxy)
      u.searchParams.set("__target", input)
      return globalThis.fetch(u.toString(), init)
    }
    if (proxy && input instanceof URL) {
      const u = new URL(proxy)
      u.searchParams.set("__target", input.toString())
      return globalThis.fetch(u.toString(), init)
    }
    return globalThis.fetch(input as RequestInfo, init)
  }
  return Promise.resolve(wrapped)
}

export function isFetchNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  if (err.name === "AbortError") return false
  if (err.name === "TypeError") return true
  if (err.message === "Load failed") return true
  if (err.message === "Failed to fetch") return true
  if (err.message.includes("network error")) return true
  return false
}
