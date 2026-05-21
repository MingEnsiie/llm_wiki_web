/**
 * Local embedder via @xenova/transformers. Loaded on demand so the
 * ~30MB MiniLM model is only fetched when the user opts in. Wired up
 * to the existing `lib/embedding.ts` config: the user picks
 * "Local: Xenova/all-MiniLM-L6-v2" as their embedding model and the
 * provider field is set to `local`.
 */
type Pipe = (text: string | string[], opts?: Record<string, unknown>) => Promise<{ data: Float32Array; dims: number[] }>

let pipePromise: Promise<Pipe> | null = null

export async function getLocalEmbedder(
  modelId = "Xenova/all-MiniLM-L6-v2",
): Promise<Pipe> {
  if (!pipePromise) {
    pipePromise = (async () => {
      const transformers = await import("@xenova/transformers")
      // Cache models in IndexedDB-backed Cache Storage.
      transformers.env.allowLocalModels = false
      transformers.env.useBrowserCache = true
      const pipeline = transformers.pipeline as unknown as (
        task: string,
        model: string,
      ) => Promise<Pipe>
      return pipeline("feature-extraction", modelId)
    })()
  }
  return pipePromise
}

export async function embedTextsLocal(
  texts: string[],
  modelId?: string,
): Promise<number[][]> {
  const pipe = await getLocalEmbedder(modelId)
  const out: number[][] = []
  for (const t of texts) {
    const r = await pipe(t, { pooling: "mean", normalize: true })
    out.push(Array.from(r.data))
  }
  return out
}
