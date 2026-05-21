import { readFile, writeFile, fileExists } from "@/commands/fs"

export type UserMdSection = "Confusions" | "Preferences" | "Goals"

const TEMPLATE = "# USER\n\n## Confusions\n\n## Preferences\n\n## Goals\n"

function joinPath(root: string, name: string): string {
  return `${root.replace(/\/+$/, "")}/${name}`
}

export async function appendToUserMd(
  wikiRoot: string,
  section: UserMdSection,
  line: string,
): Promise<void> {
  const path = joinPath(wikiRoot, "USER.md")
  let content: string
  if (await fileExists(path)) {
    content = await readFile(path)
  } else {
    content = TEMPLATE
  }
  if (!content.endsWith("\n")) content += "\n"

  const formatted = line.startsWith("- ") ? line : `- ${line}`
  const formattedTrim = formatted.trim()

  const allLines = content.split("\n")
  const headingIdx = allLines.findIndex(
    (l) => l.trim() === `## ${section}`,
  )
  if (headingIdx === -1) {
    let appended = content
    if (!appended.endsWith("\n")) appended += "\n"
    appended += `\n## ${section}\n\n${formatted}\n`
    await writeFile(path, appended)
    return
  }

  let nextIdx = allLines.length
  for (let i = headingIdx + 1; i < allLines.length; i++) {
    if (/^## /.test(allLines[i])) {
      nextIdx = i
      break
    }
  }

  const body = allLines.slice(headingIdx + 1, nextIdx)
  if (body.some((l) => l.trim() === formattedTrim)) return

  while (body.length > 0 && body[body.length - 1].trim() === "") body.pop()
  body.push(formatted)
  if (nextIdx < allLines.length) body.push("")

  const merged = [
    ...allLines.slice(0, headingIdx + 1),
    ...body,
    ...allLines.slice(nextIdx),
  ]
  let out = merged.join("\n")
  if (!out.endsWith("\n")) out += "\n"
  await writeFile(path, out)
}
