/**
 * XLSX/XLS/ODS → Markdown tables via SheetJS.
 */
import { readFileBytes } from "../fs/fsa-adapter"

export async function extractXlsxText(absPath: string): Promise<string> {
  const XLSX = await import("xlsx")
  const bytes = await readFileBytes(absPath)
  const wb = XLSX.read(bytes, { type: "array" })
  const out: string[] = []
  for (const name of wb.SheetNames) {
    const sheet = wb.Sheets[name]
    const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      blankrows: false,
    }) as unknown[][]
    if (rows.length === 0) continue
    out.push(`\n\n## ${name}\n`)
    out.push(rowsToMarkdown(rows))
  }
  return out.join("\n")
}

function rowsToMarkdown(rows: unknown[][]): string {
  const ncols = rows.reduce((m, r) => Math.max(m, r.length), 0)
  if (ncols === 0) return ""
  const fmt = (r: unknown[]) =>
    "| " +
    Array.from({ length: ncols }, (_, i) => String(r[i] ?? "").replace(/\|/g, "\\|"))
      .join(" | ") +
    " |"
  const out: string[] = [fmt(rows[0])]
  out.push("| " + Array(ncols).fill("---").join(" | ") + " |")
  for (let i = 1; i < rows.length; i++) out.push(fmt(rows[i]))
  return out.join("\n")
}
