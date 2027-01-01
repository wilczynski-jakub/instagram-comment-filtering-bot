import { parseDateText } from "./date-text.mts"
import { readRequiredSetting } from "./environment.mts"

const RESET_HEADING = "RESET"
const MAX_RULES_LENGTH = 20000
const REQUEST_TIMEOUT_MS = 8000
const CACHE_LIFETIME_MS = 60000

let cachedRules = { text: "", expiresAt: 0 }

export interface ModerationRuleSections {
  hide: string
  keep: string
  reset: string
}

export function extractModerationRuleSections(text: string): ModerationRuleSections {
  type SectionName = "HIDE" | "KEEP" | "RESET"
  let currentSection: SectionName | null = null
  const sections: Record<SectionName, string[]> = {
    HIDE: [],
    KEEP: [],
    RESET: [],
  }

  for (const line of text.split(/\r?\n/)) {
    const heading = line.trim().replace(/^#+\s*/, "").replace(/:$/, "").trim().toUpperCase()

    if (heading === "HIDE" || heading === "KEEP") {
      currentSection = heading
    } else if (heading === RESET_HEADING) {
      currentSection = "RESET"
    } else if (currentSection) {
      sections[currentSection].push(line)
    }
  }

  const result = {
    hide: sections.HIDE.join("\n").trim(),
    keep: sections.KEEP.join("\n").trim(),
    reset: sections.RESET.join("\n").trim(),
  }

  if (!result.hide || !result.keep) {
    throw new Error("Rules document must contain non-empty HIDE and KEEP sections")
  }

  return result
}

async function downloadRules() {
  const response = await fetch(readRequiredSetting("RULES_DOCUMENT_URL"), { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  const text = (await response.text()).trim()

  if (!response.ok || text.length > MAX_RULES_LENGTH) {
    throw new Error(`Rules document is not usable (status ${response.status}, ${text.length} characters)`)
  }

  extractModerationRuleSections(text)
  return text
}

export async function readResetDate() {
  const rules = await readModerationRules()
  const resetSectionStart = rules.indexOf(RESET_HEADING)

  if (resetSectionStart === -1) {
    return null
  }

  return parseDateText(rules.slice(resetSectionStart))
}

export async function readModerationRules() {
  if (Date.now() > cachedRules.expiresAt) {
    cachedRules = { text: await downloadRules(), expiresAt: Date.now() + CACHE_LIFETIME_MS }
  }

  return cachedRules.text
}

export async function readModerationRuleSections() {
  return extractModerationRuleSections(await readModerationRules())
}
