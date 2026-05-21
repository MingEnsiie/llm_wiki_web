/**
 * IndexedDB-backed vector store. Mirrors the LanceDB command surface
 * used by `lib/embedding.ts`. All operations run in-process; small
 * scale (< 50k chunks) is comfortably handled by brute-force cosine.
 */
import { db, type EmbeddingRecord } from "../store/idb-store"

export interface UpsertChunksArgs {
  projectPath: string
  pagePath: string
  chunks: { index: number; text: string; vector: number[]; hash: string }[]
}

export interface SearchChunksArgs {
  projectPath: string
  queryVector: number[]
  topK?: number
}

export interface SearchResult {
  pagePath: string
  chunkIndex: number
  text: string
  score: number
}

export async function upsertChunks(args: UpsertChunksArgs): Promise<void> {
  const projectId = projectIdOf(args.projectPath)
  const rows: EmbeddingRecord[] = args.chunks.map((c) => ({
    id: `${projectId}::${args.pagePath}::${c.index}`,
    projectId,
    pagePath: args.pagePath,
    chunkIndex: c.index,
    hash: c.hash,
    vector: c.vector,
    text: c.text,
    updatedAt: Date.now(),
  }))
  // Replace all rows for this page atomically.
  await db.transaction("rw", db.embeddings, async () => {
    await db.embeddings
      .where("pagePath")
      .equals(args.pagePath)
      .and((r) => r.projectId === projectId)
      .delete()
    await db.embeddings.bulkPut(rows)
  })
}

export async function searchChunks(
  args: SearchChunksArgs,
): Promise<SearchResult[]> {
  const projectId = projectIdOf(args.projectPath)
  const rows = await db.embeddings
    .where("projectId")
    .equals(projectId)
    .toArray()
  const q = args.queryVector
  const qNorm = norm(q)
  const scored = rows.map((r) => ({
    r,
    score: cosine(q, r.vector, qNorm),
  }))
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, args.topK ?? 16).map(({ r, score }) => ({
    pagePath: r.pagePath,
    chunkIndex: r.chunkIndex,
    text: r.text,
    score,
  }))
}

export async function deletePage(args: {
  projectPath: string
  pagePath: string
}): Promise<void> {
  const projectId = projectIdOf(args.projectPath)
  await db.embeddings
    .where("pagePath")
    .equals(args.pagePath)
    .and((r) => r.projectId === projectId)
    .delete()
}

export async function countChunks(args: {
  projectPath: string
}): Promise<number> {
  const projectId = projectIdOf(args.projectPath)
  return db.embeddings.where("projectId").equals(projectId).count()
}

/* helpers --------------------------------------------------------- */

function projectIdOf(projectPath: string): string {
  // accepts either a synthetic project absolute path or a raw id
  const m = /\/__llmwiki__\/([^/]+)/.exec(projectPath)
  return m ? m[1] : projectPath
}

function norm(v: number[]): number {
  let s = 0
  for (let i = 0; i < v.length; i++) s += v[i] * v[i]
  return Math.sqrt(s) || 1
}

function cosine(a: number[], b: number[], aNorm?: number): number {
  let dot = 0
  let bn = 0
  const an = aNorm ?? norm(a)
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    bn += b[i] * b[i]
  }
  return dot / (an * (Math.sqrt(bn) || 1))
}
