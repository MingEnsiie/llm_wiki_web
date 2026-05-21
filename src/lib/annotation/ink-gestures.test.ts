import { describe, it, expect } from "vitest"
import { classifyGesture, rdp, segmentIntersection } from "./ink-gestures"
import type { Stroke } from "./ink-gestures"

function rotate(stroke: Stroke, theta: number, cx = 0, cy = 0): Stroke {
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  return stroke.map((p) => {
    const dx = p[0] - cx
    const dy = p[1] - cy
    return [cx + dx * c - dy * s, cy + dx * s + dy * c]
  })
}

function translate(stroke: Stroke, tx: number, ty: number): Stroke {
  return stroke.map((p) => [p[0] + tx, p[1] + ty])
}

function scale(stroke: Stroke, k: number): Stroke {
  return stroke.map((p) => [p[0] * k, p[1] * k])
}

function jitter(stroke: Stroke, amp: number, seed = 1): Stroke {
  let n = seed
  const rand = () => {
    n = (n * 9301 + 49297) % 233280
    return n / 233280 - 0.5
  }
  return stroke.map((p) => [p[0] + rand() * amp * 2, p[1] + rand() * amp * 2])
}

function densify(stroke: Stroke, perEdge = 8): Stroke {
  const out: Stroke = []
  for (let i = 0; i < stroke.length - 1; i++) {
    const a = stroke[i]
    const b = stroke[i + 1]
    for (let k = 0; k < perEdge; k++) {
      const t = k / perEdge
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  out.push(stroke[stroke.length - 1])
  return out
}

function triangle(size = 100, perEdge = 12): Stroke {
  const verts: Stroke = [
    [0, 0],
    [size, 0],
    [size / 2, -size * 0.866],
    [0, 0],
  ]
  return densify(verts, perEdge)
}

function circle(radius = 50, samples = 64, cx = 0, cy = 0): Stroke {
  const pts: Stroke = []
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * Math.PI * 2
    pts.push([cx + Math.cos(t) * radius, cy + Math.sin(t) * radius])
  }
  return pts
}

function lineStroke(a: number[], b: number[], n = 16): Stroke {
  const out: Stroke = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
  }
  return out
}

describe("rdp simplification", () => {
  it("collapses a straight line to its endpoints", () => {
    const line: Stroke = [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
    ]
    const r = rdp(line, 0.1)
    expect(r.length).toBe(2)
  })

  it("keeps a corner when epsilon is small", () => {
    const corner: Stroke = [
      [0, 0],
      [10, 0],
      [10, 10],
    ]
    expect(rdp(corner, 0.5).length).toBe(3)
  })
})

describe("segmentIntersection", () => {
  it("finds proper crossing", () => {
    const r = segmentIntersection([0, 0], [10, 10], [0, 10], [10, 0])
    expect(r).not.toBeNull()
    expect(r![0]).toBeCloseTo(5)
    expect(r![1]).toBeCloseTo(5)
  })
  it("returns null when segments are parallel", () => {
    expect(segmentIntersection([0, 0], [10, 0], [0, 1], [10, 1])).toBeNull()
  })
  it("returns null when segments don't reach each other", () => {
    expect(segmentIntersection([0, 0], [1, 0], [2, -1], [2, 1])).toBeNull()
  })
})

describe("classifyGesture: triangle", () => {
  it("plain equilateral triangle", () => {
    expect(classifyGesture([triangle(100)])).toBe("triangle")
  })
  it("small triangle", () => {
    expect(classifyGesture([triangle(20)])).toBe("triangle")
  })
  it("large triangle", () => {
    expect(classifyGesture([triangle(800)])).toBe("triangle")
  })
  it("translated triangle", () => {
    expect(classifyGesture([translate(triangle(100), 500, -300)])).toBe(
      "triangle",
    )
  })
  it("rotated 30deg", () => {
    expect(classifyGesture([rotate(triangle(100), Math.PI / 6, 50, -40)])).toBe(
      "triangle",
    )
  })
  it("rotated 90deg", () => {
    expect(
      classifyGesture([rotate(triangle(100), Math.PI / 2, 50, -40)]),
    ).toBe("triangle")
  })
  it("triangle with mild noise", () => {
    expect(classifyGesture([jitter(triangle(100), 1.2, 7)])).toBe("triangle")
  })
  it("triangle with denser sampling", () => {
    expect(classifyGesture([triangle(100, 24)])).toBe("triangle")
  })
  it("scalene triangle (square-ish bbox)", () => {
    const s: Stroke = densify(
      [
        [0, 0],
        [120, 0],
        [40, -100],
        [0, 0],
      ],
      14,
    )
    expect(classifyGesture([s])).toBe("triangle")
  })
  it("triangle at offset, scaled and rotated", () => {
    const t = translate(rotate(scale(triangle(60), 2), 0.7), 800, 600)
    expect(classifyGesture([t])).toBe("triangle")
  })
})

describe("classifyGesture: circle", () => {
  it("plain circle", () => {
    expect(classifyGesture([circle(50)])).toBe("circle")
  })
  it("small circle", () => {
    expect(classifyGesture([circle(8)])).toBe("circle")
  })
  it("big circle", () => {
    expect(classifyGesture([circle(400)])).toBe("circle")
  })
  it("translated circle", () => {
    expect(classifyGesture([circle(60, 64, 1000, -200)])).toBe("circle")
  })
  it("noisy circle", () => {
    expect(classifyGesture([jitter(circle(80, 96), 1.5, 11)])).toBe("circle")
  })
  it("ellipse-ish circle (still closed, smooth)", () => {
    const s = circle(80, 96).map(
      (p) => [p[0], p[1] * 0.7] as number[],
    )
    expect(classifyGesture([s])).toBe("circle")
  })
  it("rotated circle (still circle)", () => {
    expect(classifyGesture([rotate(circle(80, 64), 1.1)])).toBe("circle")
  })
  it("low-sample but smooth circle", () => {
    expect(classifyGesture([circle(80, 32)])).toBe("circle")
  })
})

describe("classifyGesture: cross", () => {
  it("plain cross", () => {
    const a = lineStroke([0, 0], [100, 100])
    const b = lineStroke([0, 100], [100, 0])
    expect(classifyGesture([a, b])).toBe("cross")
  })
  it("orthogonal cross", () => {
    const a = lineStroke([-50, 0], [50, 0])
    const b = lineStroke([0, -50], [0, 50])
    expect(classifyGesture([a, b])).toBe("cross")
  })
  it("translated cross", () => {
    const a = lineStroke([900, 100], [1000, 200])
    const b = lineStroke([900, 200], [1000, 100])
    expect(classifyGesture([a, b])).toBe("cross")
  })
  it("noisy cross", () => {
    const a = jitter(lineStroke([0, 0], [100, 100]), 1.0, 3)
    const b = jitter(lineStroke([0, 100], [100, 0]), 1.0, 5)
    expect(classifyGesture([a, b])).toBe("cross")
  })
  it("rotated cross", () => {
    const theta = 0.4
    const a = rotate(lineStroke([0, 0], [100, 100]), theta, 50, 50)
    const b = rotate(lineStroke([0, 100], [100, 0]), theta, 50, 50)
    expect(classifyGesture([a, b])).toBe("cross")
  })
  it("strokes that don't cross -> freehand", () => {
    const a = lineStroke([0, 0], [100, 0])
    const b = lineStroke([0, 50], [100, 50])
    expect(classifyGesture([a, b])).toBe("freehand")
  })
  it("crossing only at endpoints (outside inner 60%) -> freehand", () => {
    const a = lineStroke([0, 0], [100, 0])
    const b = lineStroke([100, 0], [100, 100])
    expect(classifyGesture([a, b])).toBe("freehand")
  })
  it("very imbalanced lengths -> freehand", () => {
    const a = lineStroke([0, 0], [400, 0])
    const b = lineStroke([200, -10], [200, 10])
    expect(classifyGesture([a, b])).toBe("freehand")
  })
})

describe("classifyGesture: freehand fallbacks", () => {
  it("empty input", () => {
    expect(classifyGesture([])).toBe("freehand")
  })
  it("too short stroke", () => {
    expect(classifyGesture([[[0, 0]]])).toBe("freehand")
  })
  it("open arc", () => {
    const arc: Stroke = []
    for (let i = 0; i < 32; i++) {
      const t = (i / 32) * Math.PI
      arc.push([Math.cos(t) * 50, Math.sin(t) * 50])
    }
    expect(classifyGesture([arc])).toBe("freehand")
  })
  it("zigzag (4 corners closed)", () => {
    const s: Stroke = densify(
      [
        [0, 0],
        [50, 50],
        [100, 0],
        [50, -50],
        [0, 0],
      ],
      8,
    )
    expect(classifyGesture([s])).toBe("freehand")
  })
  it("3 strokes -> freehand", () => {
    const a = lineStroke([0, 0], [10, 0])
    const b = lineStroke([0, 5], [10, 5])
    const c = lineStroke([5, 0], [5, 5])
    expect(classifyGesture([a, b, c])).toBe("freehand")
  })
  it("triangle that's far from closed -> freehand", () => {
    const s: Stroke = densify(
      [
        [0, 0],
        [100, 0],
        [50, -86],
      ],
      12,
    )
    expect(classifyGesture([s])).toBe("freehand")
  })
})

describe("classifyGesture: property-style sweeps", () => {
  it("triangle survives small jitter at many seeds", () => {
    let ok = 0
    for (let seed = 1; seed <= 8; seed++) {
      if (classifyGesture([jitter(triangle(120), 1.0, seed)]) === "triangle")
        ok++
    }
    expect(ok).toBeGreaterThanOrEqual(7)
  })

  it("circle survives small jitter at many seeds", () => {
    let ok = 0
    for (let seed = 1; seed <= 8; seed++) {
      if (classifyGesture([jitter(circle(80, 96), 1.5, seed)]) === "circle")
        ok++
    }
    expect(ok).toBeGreaterThanOrEqual(7)
  })

  it("triangle survives many rotations", () => {
    let ok = 0
    const N = 8
    for (let i = 0; i < N; i++) {
      const theta = (i / N) * Math.PI * 2
      const s = rotate(triangle(100), theta, 50, -40)
      if (classifyGesture([s]) === "triangle") ok++
    }
    expect(ok).toBeGreaterThanOrEqual(N - 1)
  })

  it("cross survives many rotations", () => {
    let ok = 0
    const N = 8
    for (let i = 0; i < N; i++) {
      const theta = (i / N) * Math.PI * 2
      const a = rotate(lineStroke([-50, 0], [50, 0]), theta)
      const b = rotate(lineStroke([0, -50], [0, 50]), theta)
      if (classifyGesture([a, b]) === "cross") ok++
    }
    expect(ok).toBeGreaterThanOrEqual(N - 1)
  })

  it("circle survives many sample counts", () => {
    let ok = 0
    const counts = [16, 24, 32, 48, 64, 96, 128]
    for (const c of counts) {
      if (classifyGesture([circle(60, c)]) === "circle") ok++
    }
    expect(ok).toBe(counts.length)
  })
})
