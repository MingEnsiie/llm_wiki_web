import { describe, it, expect, vi, afterEach } from "vitest"
import { realFs, createTempProject, fileExists } from "@/test-helpers/fs-temp"

vi.mock("@/commands/fs", () => realFs)

import {
  getCachedOutline,
  setCachedOutline,
  conceptPathToSlug,
  relativeConceptPath,
} from "./cache"

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  while (cleanups.length) {
    const c = cleanups.pop()
    if (c) await c()
  }
})

describe("mindmap cache", () => {
  it("conceptPathToSlug strips .md and replaces / with __", () => {
    expect(conceptPathToSlug("wiki/concepts/rope.md")).toBe("wiki__concepts__rope")
    expect(conceptPathToSlug("wiki/concepts/sub/dir/foo.md")).toBe("wiki__concepts__sub__dir__foo")
    expect(conceptPathToSlug("foo")).toBe("foo")
  })

  it("relativeConceptPath strips the project prefix", () => {
    expect(relativeConceptPath("/proj", "/proj/wiki/concepts/x.md")).toBe("wiki/concepts/x.md")
    expect(relativeConceptPath("/proj/", "/proj/wiki/concepts/x.md")).toBe("wiki/concepts/x.md")
    expect(relativeConceptPath("/other", "/proj/wiki/concepts/x.md")).toBe("/proj/wiki/concepts/x.md")
  })

  it("returns null when no cached outline exists", async () => {
    const tmp = await createTempProject("mindmap-cache")
    cleanups.push(tmp.cleanup)
    expect(await getCachedOutline(tmp.path, "wiki__concepts__rope")).toBeNull()
  })

  it("round-trips an outline through set/get", async () => {
    const tmp = await createTempProject("mindmap-cache")
    cleanups.push(tmp.cleanup)
    const md = "# Rope\n\n- alpha\n- beta\n"
    await setCachedOutline(tmp.path, "wiki__concepts__rope", md)
    expect(await fileExists(`${tmp.path}/.llm-wiki/mindmaps/wiki__concepts__rope.md`)).toBe(true)
    expect(await getCachedOutline(tmp.path, "wiki__concepts__rope")).toBe(md)
  })

  it("setCachedOutline is idempotent — overwrites prior content", async () => {
    const tmp = await createTempProject("mindmap-cache")
    cleanups.push(tmp.cleanup)
    await setCachedOutline(tmp.path, "slug", "# A\n- x")
    await setCachedOutline(tmp.path, "slug", "# B\n- y")
    expect(await getCachedOutline(tmp.path, "slug")).toBe("# B\n- y")
  })
})
