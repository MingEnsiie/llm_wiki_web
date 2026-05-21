/**
 * DOCX → Markdown via mammoth + turndown.
 */
import { readFileBytes } from "../fs/fsa-adapter"

export async function extractDocxText(absPath: string): Promise<string> {
  const bytes = await readFileBytes(absPath)
  const [{ default: mammoth }, { default: TurndownService }] = await Promise.all(
    [import("mammoth/mammoth.browser"), import("turndown")],
  )
  const ab = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(ab).set(bytes)
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: ab })
  const td = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced" })
  return td.turndown(html)
}
