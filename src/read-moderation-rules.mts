import { parseDateText } from "./date-text.mts"
import { readRequiredSetting } from "./environment.mts"

const RESET_HEADING = "RESET"
const OPTIONS_HEADING = "OPTIONS"
const MAX_RULES_LENGTH = 20000
const REQUEST_TIMEOUT_MS = 8000
const CACHE_LIFETIME_MS = 60000

// Used when the document has no such option
const DEFAULT_OPTIONS = {
  INSTAGRAM_MAX_POSTS: 10,
  FACEBOOK_MAX_POSTS: 10,
  INSTAGRAM_MAX_COMMENTS_PER_POST: 50,
  FACEBOOK_MAX_COMMENTS_PER_POST: 50,
}

export type OptionName =
  keyof typeof DEFAULT_OPTIONS

export interface BotOptions {
  values: Record<OptionName, number>
  fromDocument: OptionName[]
}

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
    } else if (heading === OPTIONS_HEADING) {
      // Options are not rules for Claude
      currentSection = null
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

function isKnownOption(
  name: string,
): name is OptionName {
  return Object.hasOwn(DEFAULT_OPTIONS, name)
}

// Meta allows at most 100 posts per request
const MAX_POSTS_LIMIT = 100

function isAllowedValue(
  name: OptionName,
  value: string,
) {
  if (!/^[1-9]\d*$/.test(value)) {
    return false
  }

  const isPostsOption =
    name.endsWith("_MAX_POSTS")

  return !isPostsOption ||
    Number(value) <= MAX_POSTS_LIMIT
}

function toHeading(line: string) {
  return line
    .trim()
    .replace(/^#+\s*/, "")
    .replace(/:$/, "")
    .trim()
    .toUpperCase()
}

// Looks only for a name line followed by
// a number line, inside the OPTIONS section
export function extractOptions(text: string) {
  const lines = text.split(/\r?\n/)
  const found: Partial<Record<OptionName, number>> = {}
  let isInOptions = false

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim()
    const heading = toHeading(line)

    if (heading === OPTIONS_HEADING) {
      isInOptions = true
    } else if (
      ["HIDE", "KEEP", RESET_HEADING]
        .includes(heading)
    ) {
      isInOptions = false
    } else if (isInOptions && isKnownOption(line)) {
      const value = lines[index + 1]?.trim() ?? ""

      if (isAllowedValue(line, value)) {
        found[line] = Number(value)
      }
    }
  }

  return found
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

export async function readOptions(): Promise<BotOptions> {
  const found = extractOptions(
    await readModerationRules(),
  )

  return {
    values: { ...DEFAULT_OPTIONS, ...found },
    fromDocument: Object.keys(
      found,
    ) as OptionName[],
  }
}

export async function readModerationRuleSections() {
  return extractModerationRuleSections(await readModerationRules())
}
