import { getStore } from "@netlify/blobs"
import { parseDateText } from "./date-text.mts"
import { readRequiredSetting } from "./environment.mts"

const REQUIRED_HEADINGS = ["HIDE", "KEEP"]
const RESET_HEADING = "RESET"
const MAX_RULES_LENGTH = 20000
const REQUEST_TIMEOUT_MS = 5000
const CACHE_LIFETIME_MS = 60000
const BACKUP_KEY = "last-working-rules"

let cachedRules = { text: "", expiresAt: 0 }

async function downloadRules() {
  const response = await fetch(readRequiredSetting("RULES_DOCUMENT_URL"), { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  const text = (await response.text()).trim()
  const hasAllHeadings = REQUIRED_HEADINGS.every(heading => text.includes(heading))

  if (!response.ok || !hasAllHeadings || text.length > MAX_RULES_LENGTH) {
    throw new Error(`Rules document is not usable (status ${response.status}, ${text.length} characters)`)
  }

  return text
}

async function downloadRulesOrUseBackup() {
  const backupStore = getStore("moderation-rules")

  try {
    const rules = await downloadRules()
    await backupStore.set(BACKUP_KEY, rules)

    return rules
  } catch (error) {
    console.error("Using the last working rules:", error)
    const backup = await backupStore.get(BACKUP_KEY)

    if (!backup) {
      throw new Error("There are no working rules yet")
    }

    return backup
  }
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
    cachedRules = { text: await downloadRulesOrUseBackup(), expiresAt: Date.now() + CACHE_LIFETIME_MS }
  }

  return cachedRules.text
}
