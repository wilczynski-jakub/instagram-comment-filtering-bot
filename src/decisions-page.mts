import { readFile } from "node:fs/promises"
import { join } from "node:path"

const PAGE_ASSETS_DIRECTORY = "src"
const TEMPLATE_FILE = "decisions-page.html"
const STYLE_FILE = "decisions-page.css"
const SCRIPT_FILE = "decisions-page.js"
const DATA_PATTERN = /<script type="application\/json" id="decisions-data">([\s\S]*?)<\/script>/

export interface StoredDecision {
  platform?: string
  commentId: string
  postUrl: string
  postCaption: string | null
  text: string
  status: string
  reason: string
  note: string | null
  decidedAt: string
  decidedAtText: string
}

export function readDecisionsFromPage(page: string): StoredDecision[] {
  const match = page.match(DATA_PATTERN)

  return match ? JSON.parse(match[1]) : []
}

function readPageAsset(fileName: string) {
  return readFile(join(process.cwd(), PAGE_ASSETS_DIRECTORY, fileName), "utf-8")
}

export async function buildDecisionsPage(decisions: StoredDecision[]) {
  const [template, style, script] = await Promise.all([
    readPageAsset(TEMPLATE_FILE),
    readPageAsset(STYLE_FILE),
    readPageAsset(SCRIPT_FILE),
  ])
  const dataJson = JSON.stringify(decisions).replaceAll("<", "\\u003c")

  return template
    .replace("{{STYLE}}", () => style)
    .replace("{{SCRIPT}}", () => script)
    .replace("{{DATA}}", () => dataJson)
}
