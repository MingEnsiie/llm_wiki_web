import { describe, it, expect, beforeEach, vi } from "vitest"

vi.mock("@/commands/fs", () => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
  fileExists: vi.fn(),
}))

import { appendToUserMd } from "./append"
import { readFile, writeFile, fileExists } from "@/commands/fs"

const rf = vi.mocked(readFile)
const wf = vi.mocked(writeFile)
const ex = vi.mocked(fileExists)

const TEMPLATE = "# USER\n\n## Confusions\n\n## Preferences\n\n## Goals\n"

beforeEach(() => {
  rf.mockReset()
  wf.mockReset()
  ex.mockReset()
})

describe("appendToUserMd", () => {
  it("creates USER.md from template when missing", async () => {
    ex.mockResolvedValue(false)
    await appendToUserMd("/wiki", "Confusions", "I am confused")
    expect(wf).toHaveBeenCalledTimes(1)
    const [path, body] = wf.mock.calls[0]
    expect(path).toBe("/wiki/USER.md")
    expect(body).toContain("## Confusions\n- I am confused\n")
    expect(body).toContain("## Preferences")
    expect(body).toContain("## Goals")
  })

  it("appends to correct section, leaves others untouched", async () => {
    ex.mockResolvedValue(true)
    rf.mockResolvedValue(
      "# USER\n\n## Confusions\n- old\n\n## Preferences\n- pref-keep\n\n## Goals\n- goal-keep\n",
    )
    await appendToUserMd("/wiki", "Preferences", "new pref")
    const body = wf.mock.calls[0][1]
    expect(body).toContain("## Preferences\n- pref-keep\n- new pref\n")
    expect(body).toContain("- old")
    expect(body).toContain("- goal-keep")
  })

  it("dedupes identical line", async () => {
    ex.mockResolvedValue(true)
    rf.mockResolvedValue(
      "# USER\n\n## Confusions\n- dup\n\n## Preferences\n\n## Goals\n",
    )
    await appendToUserMd("/wiki", "Confusions", "dup")
    expect(wf).not.toHaveBeenCalled()
  })

  it("dedupes when line is already prefixed with '- '", async () => {
    ex.mockResolvedValue(true)
    rf.mockResolvedValue(
      "# USER\n\n## Confusions\n- dup\n\n## Preferences\n\n## Goals\n",
    )
    await appendToUserMd("/wiki", "Confusions", "- dup")
    expect(wf).not.toHaveBeenCalled()
  })

  it("handles file with missing trailing newline", async () => {
    ex.mockResolvedValue(true)
    rf.mockResolvedValue(
      "# USER\n\n## Confusions\n\n## Preferences\n\n## Goals\n- last",
    )
    await appendToUserMd("/wiki", "Goals", "another")
    const body = wf.mock.calls[0][1]
    expect(body.endsWith("\n")).toBe(true)
    expect(body).toContain("- last\n- another\n")
  })

  it("uses template content when file missing and supplied list-prefixed line is preserved", async () => {
    ex.mockResolvedValue(false)
    await appendToUserMd("/wiki", "Goals", "- ship feature")
    const body = wf.mock.calls[0][1]
    expect(body).toContain("## Goals\n- ship feature\n")
    expect(body.startsWith(TEMPLATE.slice(0, 8))).toBe(true)
  })
})
