/**
 * IndexedDB-backed key/value store. Replaces `tauri-plugin-store`.
 *
 * Two layers:
 *   - `kv`: small singleton store for global settings / FSA handles.
 *   - `db`: Dexie database with named tables for project-scoped data
 *           (chats, reviews, ingest queue, embeddings).
 */
import Dexie, { type Table } from "dexie"

export interface KVRecord {
  key: string
  value: unknown
}

export interface ChatRecord {
  id: string
  projectId: string
  data: unknown
  updatedAt: number
}

export interface ReviewRecord {
  id: string
  projectId: string
  data: unknown
  updatedAt: number
}

export interface IngestQueueRecord {
  id: string
  projectId: string
  data: unknown
  updatedAt: number
}

export interface EmbeddingRecord {
  id: string // `${projectId}::${pagePath}::${chunkIndex}`
  projectId: string
  pagePath: string
  chunkIndex: number
  hash: string
  vector: number[]
  text: string
  updatedAt: number
}

class LLMWikiDB extends Dexie {
  kv!: Table<KVRecord, string>
  chats!: Table<ChatRecord, string>
  reviews!: Table<ReviewRecord, string>
  ingestQueue!: Table<IngestQueueRecord, string>
  embeddings!: Table<EmbeddingRecord, string>

  constructor() {
    super("llmwiki_cloud")
    this.version(1).stores({
      kv: "key",
      chats: "id, projectId, updatedAt",
      reviews: "id, projectId, updatedAt",
      ingestQueue: "id, projectId, updatedAt",
      embeddings: "id, projectId, pagePath",
    })
  }
}

export const db = new LLMWikiDB()

/* ------------------------------------------------------------------ */
/* kv (global) — used by FSA project meta + settings                   */
/* ------------------------------------------------------------------ */

export const kv = {
  async get<T>(key: string): Promise<T | undefined> {
    const row = await db.kv.get(key)
    return row?.value as T | undefined
  },
  async set<T>(key: string, value: T): Promise<void> {
    await db.kv.put({ key, value })
  },
  async del(key: string): Promise<void> {
    await db.kv.delete(key)
  },
  async entries(): Promise<[string, unknown][]> {
    const rows = await db.kv.toArray()
    return rows.map((r) => [r.key, r.value])
  },
}

/* ------------------------------------------------------------------ */
/* Tauri-plugin-store compatibility shim                               */
/* ------------------------------------------------------------------ */

interface CompatStore {
  get<T = unknown>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<boolean>
  save(): Promise<void>
  has(key: string): Promise<boolean>
  keys(): Promise<string[]>
  values<T = unknown>(): Promise<T[]>
  entries<T = unknown>(): Promise<[string, T][]>
  clear(): Promise<void>
}

const stores = new Map<string, CompatStore>()

/**
 * Drop-in replacement for `import { load } from '@tauri-apps/plugin-store'`.
 * Each "filename" maps to a key prefix in our `kv` table.
 */
export async function load(
  filename: string,
  _options?: { autoSave?: boolean; defaults?: Record<string, unknown> },
): Promise<CompatStore> {
  if (stores.has(filename)) return stores.get(filename)!
  const prefix = `store:${filename}:`
  const inMemory = new Map<string, unknown>()

  // Hydrate from kv on first load.
  for (const [k, v] of await kv.entries()) {
    if (k.startsWith(prefix)) inMemory.set(k.slice(prefix.length), v)
  }

  const store: CompatStore = {
    async get<T>(key: string) {
      return inMemory.get(key) as T | undefined
    },
    async set(key, value) {
      inMemory.set(key, value)
      await kv.set(prefix + key, value)
    },
    async delete(key) {
      const had = inMemory.delete(key)
      await kv.del(prefix + key)
      return had
    },
    async save() {
      /* writes happen synchronously in set/delete */
    },
    async has(key) {
      return inMemory.has(key)
    },
    async keys() {
      return Array.from(inMemory.keys())
    },
    async values<T>() {
      return Array.from(inMemory.values()) as T[]
    },
    async entries<T>() {
      return Array.from(inMemory.entries()) as [string, T][]
    },
    async clear() {
      for (const k of inMemory.keys()) await kv.del(prefix + k)
      inMemory.clear()
    },
  }
  stores.set(filename, store)
  return store
}
