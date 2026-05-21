import type { Annotation, AnnotationKind } from "@/types/study"
import { useWikiStore } from "@/stores/wiki-store"
import { streamChat, type ChatMessage } from "@/lib/llm-client"

export const IMAGE_VISION_PROMPT =
  "You are inspecting a study page image (textbook scan, slide, photo of notes). Identify each region the reader has marked: highlighter colors, underlines, handwritten triangles (△ = important), handwritten crosses/X (✕ = wrong), arrows/circles, or other ink marks. Respond with STRICT JSON ONLY (no preamble, no markdown code fences) of the form: {\"annotations\":[{\"mark\":\"triangle\"|\"cross\"|\"highlight\",\"x\":0..1,\"y\":0..1,\"w\":0..1,\"h\":0..1,\"text\":\"verbatim text under the mark or empty string\"}]}. Coordinates are normalized 0..1 with origin at the top-left of the image. Use \"triangle\" for △, \"cross\" for ✕, and \"highlight\" for any other underline/highlight/circle/arrow mark."

interface VisionMark {
  mark: string
  x: number
  y: number
  w: number
  h: number
  text?: string
}

function blobToBase64(blob: Blob): Promise<{ base64: string; mediaType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error("FileReader error"))
    reader.onload = () => {
      const result = String(reader.result ?? "")
      const comma = result.indexOf(",")
      const header = result.slice(0, comma)
      const data = result.slice(comma + 1)
      const m = /^data:([^;]+);base64$/.exec(header)
      const mediaType = m?.[1] ?? blob.type ?? "image/png"
      resolve({ base64: data, mediaType })
    }
    reader.readAsDataURL(blob)
  })
}

function stripCodeFence(text: string): string {
  const trimmed = text.trim()
  const fenceMatch = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(trimmed)
  if (fenceMatch) return fenceMatch[1].trim()
  return trimmed
}

function classifyMark(mark: string): AnnotationKind {
  const m = mark.trim().toLowerCase()
  if (m === "triangle" || m === "△") return "important"
  if (m === "cross" || m === "x" || m === "✕" || m === "✗") return "wrong"
  return "note"
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  if (n < 0) return 0
  if (n > 1) return 1
  return n
}

export async function extractAnnotationsFromImage(
  file: File | Blob,
  sourcePath: string,
): Promise<Annotation[]> {
  const llmConfig = useWikiStore.getState().llmConfig
  const { base64, mediaType } = await blobToBase64(file)

  const messages: ChatMessage[] = [
    {
      role: "user",
      content: [
        { type: "text", text: IMAGE_VISION_PROMPT },
        { type: "image", mediaType, dataBase64: base64 },
      ],
    },
  ]

  const tokens: string[] = []
  let streamError: Error | null = null
  await streamChat(
    llmConfig,
    messages,
    {
      onToken: (t) => tokens.push(t),
      onDone: () => {},
      onError: (e) => {
        streamError = e
      },
    },
    undefined,
    { temperature: 0, max_tokens: 2048 },
  )
  if (streamError) throw streamError as Error

  const raw = tokens.join("").trim()
  if (!raw) return []

  let parsed: { annotations?: VisionMark[] }
  try {
    parsed = JSON.parse(stripCodeFence(raw)) as { annotations?: VisionMark[] }
  } catch {
    return []
  }

  const list = Array.isArray(parsed.annotations) ? parsed.annotations : []
  const now = Date.now()
  const out: Annotation[] = []
  for (const item of list) {
    if (!item || typeof item !== "object") continue
    const x = clamp01(Number(item.x))
    const y = clamp01(Number(item.y))
    const w = clamp01(Number(item.w))
    const h = clamp01(Number(item.h))
    const kind = classifyMark(String(item.mark ?? ""))
    const ann: Annotation = {
      id: crypto.randomUUID(),
      sourcePath,
      kind,
      origin: "image-vision",
      selection: {
        bbox: [x, y, w, h],
        text: typeof item.text === "string" ? item.text : undefined,
      },
      conceptRefs: [],
      createdAt: now,
    }
    out.push(ann)
  }
  return out
}
