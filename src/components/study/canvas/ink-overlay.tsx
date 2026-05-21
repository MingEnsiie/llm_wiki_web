import { useEffect, useRef, useState } from "react"
import { getStroke } from "perfect-freehand"
import { classifyGesture } from "@/lib/annotation/ink-gestures"
import type { Stroke } from "@/lib/annotation/ink-gestures"
import type {
  Annotation,
  AnnotationKind,
} from "@/types/study"

export type ToolMode =
  | "pen"
  | "force-important"
  | "force-wrong"
  | "lasso"
  | "eraser"

interface InkOverlayProps {
  width: number
  height: number
  page: number
  sourcePath: string
  mode: ToolMode
  existingAnnotations: Annotation[]
  onCommit: (ann: Annotation) => void
  onErase: (annotationId: string) => void
  onPickText?: (bbox: [number, number, number, number]) => Promise<string | undefined>
}

interface LiveStroke {
  pts: number[][]
}

const QUIESCENCE_MS = 400

function bboxOfStrokes(strokes: number[][][]): [number, number, number, number] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const s of strokes) {
    for (const p of s) {
      if (p[0] < minX) minX = p[0]
      if (p[0] > maxX) maxX = p[0]
      if (p[1] < minY) minY = p[1]
      if (p[1] > maxY) maxY = p[1]
    }
  }
  if (!isFinite(minX)) return [0, 0, 0, 0]
  return [minX, minY, maxX - minX, maxY - minY]
}

function pointInBBox(
  px: number,
  py: number,
  bbox: [number, number, number, number],
): boolean {
  return (
    px >= bbox[0] &&
    px <= bbox[0] + bbox[2] &&
    py >= bbox[1] &&
    py <= bbox[1] + bbox[3]
  )
}

function gestureToKind(g: ReturnType<typeof classifyGesture>): AnnotationKind {
  if (g === "triangle") return "important"
  if (g === "cross") return "wrong"
  return "note"
}

function modeToKind(mode: ToolMode): AnnotationKind | null {
  if (mode === "force-important") return "important"
  if (mode === "force-wrong") return "wrong"
  if (mode === "lasso") return "note"
  return null
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return `ann_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

export function InkOverlay({
  width,
  height,
  page,
  sourcePath,
  mode,
  existingAnnotations,
  onCommit,
  onErase,
  onPickText,
}: InkOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const liveRef = useRef<LiveStroke | null>(null)
  const strokesRef = useRef<number[][][]>([])
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [, setTick] = useState(0)

  function repaint() {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const ratio = window.devicePixelRatio || 1
    canvas.width = Math.floor(width * ratio)
    canvas.height = Math.floor(height * ratio)
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)

    for (const ann of existingAnnotations) {
      drawAnnotation(ctx, ann)
    }

    const all = [...strokesRef.current]
    if (liveRef.current) all.push(liveRef.current.pts)
    ctx.fillStyle = mode === "force-important"
      ? "rgba(34, 197, 94, 0.85)"
      : mode === "force-wrong"
      ? "rgba(239, 68, 68, 0.85)"
      : "rgba(59, 130, 246, 0.85)"
    for (const s of all) {
      const outline = getStroke(s, { size: 4, thinning: 0.4, smoothing: 0.5, streamline: 0.5 })
      if (outline.length < 2) continue
      ctx.beginPath()
      ctx.moveTo(outline[0][0], outline[0][1])
      for (let i = 1; i < outline.length; i++)
        ctx.lineTo(outline[i][0], outline[i][1])
      ctx.closePath()
      ctx.fill()
    }
  }

  function drawAnnotation(ctx: CanvasRenderingContext2D, ann: Annotation) {
    if (ann.page !== page) return
    const [x, y, w, h] = ann.selection.bbox
    const px = x * width
    const py = y * height
    const pw = w * width
    const ph = h * height
    ctx.save()
    if (ann.kind === "important") ctx.strokeStyle = "rgba(34, 197, 94, 0.9)"
    else if (ann.kind === "wrong") ctx.strokeStyle = "rgba(239, 68, 68, 0.9)"
    else ctx.strokeStyle = "rgba(59, 130, 246, 0.9)"
    ctx.lineWidth = 1.5
    ctx.setLineDash([4, 3])
    ctx.strokeRect(px, py, pw, ph)
    ctx.restore()
  }

  useEffect(() => {
    repaint()
  })

  function commit() {
    const strokes = strokesRef.current
    if (strokes.length === 0) return
    const pageStrokes: number[][][] = strokes.map((s) =>
      s.map((p) => {
        const out = [p[0] / width, p[1] / height]
        if (p.length > 2) out.push(p[2])
        return out
      }),
    )
    let kind = modeToKind(mode)
    if (kind === null) {
      kind = gestureToKind(classifyGesture(strokes as Stroke[]))
    }
    const bbox = bboxOfStrokes(pageStrokes)
    const ann: Annotation = {
      id: newId(),
      sourcePath,
      page,
      kind,
      origin: "ink",
      selection: { bbox, strokes: pageStrokes },
      conceptRefs: [],
      createdAt: Date.now(),
    }
    strokesRef.current = []
    setTick((n) => n + 1)
    if (onPickText) {
      onPickText(bbox)
        .then((text) => {
          if (text) ann.selection.text = text
        })
        .finally(() => onCommit(ann))
    } else {
      onCommit(ann)
    }
  }

  function scheduleCommit() {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      commit()
    }, QUIESCENCE_MS)
  }

  function pointFromEvent(e: React.PointerEvent<HTMLCanvasElement>): number[] {
    const rect = e.currentTarget.getBoundingClientRect()
    return [e.clientX - rect.left, e.clientY - rect.top, e.pressure || 0.5]
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (mode === "eraser") {
      const p = pointFromEvent(e)
      const px = p[0] / width
      const py = p[1] / height
      const hit = existingAnnotations.find(
        (a) => a.page === page && pointInBBox(px, py, a.selection.bbox),
      )
      if (hit) onErase(hit.id)
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    liveRef.current = { pts: [pointFromEvent(e)] }
    setTick((n) => n + 1)
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!liveRef.current) return
    liveRef.current.pts.push(pointFromEvent(e))
    setTick((n) => n + 1)
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!liveRef.current) return
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // pointer wasn't captured
    }
    strokesRef.current.push(liveRef.current.pts)
    liveRef.current = null
    setTick((n) => n + 1)
    scheduleCommit()
  }

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        position: "absolute",
        inset: 0,
        touchAction: "none",
        cursor: mode === "eraser" ? "not-allowed" : "crosshair",
      }}
    />
  )
}

