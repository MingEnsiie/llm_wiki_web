import { create } from "zustand"
import type { Annotation } from "@/types/study"
import {
  loadAnnotations,
  appendAnnotation,
  deleteAnnotation,
  sourceHash,
} from "@/lib/annotation/persistence"

type Listener = (ann: Annotation) => void
const listeners: Listener[] = []

export function onAnnotationCreated(h: Listener): () => void {
  listeners.push(h)
  return () => {
    const i = listeners.indexOf(h)
    if (i >= 0) listeners.splice(i, 1)
  }
}

interface AnnotationState {
  byHash: Record<string, Annotation[]>
  loadFor: (sourcePath: string) => Promise<void>
  add: (ann: Annotation) => Promise<void>
  remove: (id: string, sourcePath: string) => Promise<void>
  getFor: (sourcePath: string) => Promise<Annotation[]>
}

export const useAnnotationStore = create<AnnotationState>((set, get) => ({
  byHash: {},

  loadFor: async (sourcePath) => {
    const hash = await sourceHash(sourcePath)
    const list = await loadAnnotations(sourcePath)
    set((s) => ({ byHash: { ...s.byHash, [hash]: list } }))
  },

  add: async (ann) => {
    await appendAnnotation(ann.sourcePath, ann)
    const hash = await sourceHash(ann.sourcePath)
    set((s) => {
      const cur = s.byHash[hash] ?? []
      if (cur.some((a) => a.id === ann.id)) return s
      return { byHash: { ...s.byHash, [hash]: [...cur, ann] } }
    })
    for (const l of listeners) {
      try {
        l(ann)
      } catch {
        // listeners shouldn't break the store
      }
    }
  },

  remove: async (id, sourcePath) => {
    await deleteAnnotation(sourcePath, id)
    const hash = await sourceHash(sourcePath)
    set((s) => ({
      byHash: {
        ...s.byHash,
        [hash]: (s.byHash[hash] ?? []).filter((a) => a.id !== id),
      },
    }))
  },

  getFor: async (sourcePath) => {
    const hash = await sourceHash(sourcePath)
    const cur = get().byHash[hash]
    if (cur) return cur
    await get().loadFor(sourcePath)
    return get().byHash[hash] ?? []
  },
}))
