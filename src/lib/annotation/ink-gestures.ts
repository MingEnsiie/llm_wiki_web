export type StrokePoint = number[]
export type Stroke = StrokePoint[]
export type GestureKind = "triangle" | "cross" | "circle" | "freehand"

const ANGLE_THRESHOLD_RAD = (40 * Math.PI) / 180

interface BBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
  w: number
  h: number
  max: number
}

function bbox(stroke: Stroke): BBox {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of stroke) {
    if (p[0] < minX) minX = p[0]
    if (p[0] > maxX) maxX = p[0]
    if (p[1] < minY) minY = p[1]
    if (p[1] > maxY) maxY = p[1]
  }
  const w = maxX - minX
  const h = maxY - minY
  return { minX, minY, maxX, maxY, w, h, max: Math.max(w, h) }
}

function dist(a: StrokePoint, b: StrokePoint): number {
  const dx = a[0] - b[0]
  const dy = a[1] - b[1]
  return Math.sqrt(dx * dx + dy * dy)
}

function pathLength(s: Stroke): number {
  let L = 0
  for (let i = 1; i < s.length; i++) L += dist(s[i - 1], s[i])
  return L
}

function perpDist(p: StrokePoint, a: StrokePoint, b: StrokePoint): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return dist(p, a)
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2
  const x = a[0] + t * dx
  const y = a[1] + t * dy
  return Math.hypot(p[0] - x, p[1] - y)
}

export function rdp(pts: Stroke, eps: number): Stroke {
  if (pts.length < 3) return pts.slice()
  let maxD = 0
  let idx = 0
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDist(pts[i], pts[0], pts[pts.length - 1])
    if (d > maxD) {
      maxD = d
      idx = i
    }
  }
  if (maxD > eps) {
    const left = rdp(pts.slice(0, idx + 1), eps)
    const right = rdp(pts.slice(idx), eps)
    return left.slice(0, -1).concat(right)
  }
  return [pts[0], pts[pts.length - 1]]
}

function turnAngle(prev: StrokePoint, curr: StrokePoint, next: StrokePoint): number {
  const v1x = curr[0] - prev[0]
  const v1y = curr[1] - prev[1]
  const v2x = next[0] - curr[0]
  const v2y = next[1] - curr[1]
  const a1 = Math.atan2(v1y, v1x)
  const a2 = Math.atan2(v2y, v2x)
  let d = a2 - a1
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return Math.abs(d)
}

export function segmentIntersection(
  p1: StrokePoint,
  p2: StrokePoint,
  p3: StrokePoint,
  p4: StrokePoint,
): StrokePoint | null {
  const x1 = p1[0]
  const y1 = p1[1]
  const x2 = p2[0]
  const y2 = p2[1]
  const x3 = p3[0]
  const y3 = p3[1]
  const x4 = p4[0]
  const y4 = p4[1]
  const d = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
  if (Math.abs(d) < 1e-9) return null
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / d
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / d
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)]
}

function strokesIntersect(a: Stroke, b: Stroke): StrokePoint | null {
  for (let i = 0; i < a.length - 1; i++) {
    for (let j = 0; j < b.length - 1; j++) {
      const r = segmentIntersection(a[i], a[i + 1], b[j], b[j + 1])
      if (r) return r
    }
  }
  return null
}

export function classifyGesture(strokes: Stroke[]): GestureKind {
  if (!strokes || strokes.length === 0) return "freehand"

  if (strokes.length === 2) {
    const a = strokes[0]
    const b = strokes[1]
    if (a.length < 2 || b.length < 2) return "freehand"
    const ix = strokesIntersect(a, b)
    if (!ix) return "freehand"
    const aB = bbox(a)
    const bB = bbox(b)
    const insideA =
      ix[0] >= aB.minX + 0.2 * aB.w &&
      ix[0] <= aB.maxX - 0.2 * aB.w &&
      ix[1] >= aB.minY + 0.2 * aB.h &&
      ix[1] <= aB.maxY - 0.2 * aB.h
    const insideB =
      ix[0] >= bB.minX + 0.2 * bB.w &&
      ix[0] <= bB.maxX - 0.2 * bB.w &&
      ix[1] >= bB.minY + 0.2 * bB.h &&
      ix[1] <= bB.maxY - 0.2 * bB.h
    if (!insideA || !insideB) return "freehand"
    const la = pathLength(a)
    const lb = pathLength(b)
    if (la <= 0 || lb <= 0) return "freehand"
    const ratio = Math.max(la, lb) / Math.min(la, lb)
    if (ratio > 2) return "freehand"
    return "cross"
  }

  if (strokes.length !== 1) return "freehand"

  const s = strokes[0]
  if (s.length < 3) return "freehand"
  const B = bbox(s)
  if (B.max <= 0) return "freehand"

  const closed = dist(s[0], s[s.length - 1]) <= 0.1 * B.max
  if (!closed) return "freehand"

  const eps = 0.02 * B.max
  const simplified = rdp(s, eps)

  let loop = simplified.slice()
  while (
    loop.length >= 2 &&
    dist(loop[0], loop[loop.length - 1]) <= eps * 2
  ) {
    loop = loop.slice(0, -1)
  }
  if (loop.length < 3) return "freehand"

  let cornerCount = 0
  for (let i = 0; i < loop.length; i++) {
    const prev = loop[(i - 1 + loop.length) % loop.length]
    const curr = loop[i]
    const next = loop[(i + 1) % loop.length]
    if (turnAngle(prev, curr, next) > ANGLE_THRESHOLD_RAD) cornerCount++
  }

  const aspect = B.h > 0 ? B.w / B.h : Infinity

  if (cornerCount === 3 && aspect >= 0.5 && aspect <= 2) return "triangle"
  if (cornerCount < 3) return "circle"
  return "freehand"
}

