import Anthropic from "@anthropic-ai/sdk"

const FALLBACK_MODEL = "claude-haiku-5-5"
// One digit, one hyphen, one digit
const HAIKU_ID_PATTERN = /^claude-haiku-\d-\d$/
const LIST_TIMEOUT_MS = 3000

export interface ModelChoice {
  model: string
  isFromList: boolean
  note: string
}

interface ListedModel {
  id: string
  created_at: string
}

function pickNewestHaiku(
  models: ListedModel[],
) {
  const haikus = models.filter(
    (model) => HAIKU_ID_PATTERN.test(model.id),
  )

  haikus.sort((first, second) =>
    second.created_at.localeCompare(
      first.created_at,
    ))

  return haikus[0]?.id ?? null
}

async function fetchModelList() {
  const client = new Anthropic({
    timeout: LIST_TIMEOUT_MS,
    maxRetries: 0,
  })
  const page = await client.models.list({
    limit: 100,
  })

  return page.data as ListedModel[]
}

function useFallback(reason: string): ModelChoice {
  return {
    model: FALLBACK_MODEL,
    isFromList: false,
    note: `Model ${FALLBACK_MODEL} used as ` +
      `a fallback: ${reason}.`,
  }
}

async function findModel(): Promise<ModelChoice> {
  try {
    const models = await fetchModelList()
    const newest = pickNewestHaiku(models)

    if (newest === null) {
      return useFallback(
        "the model list has no matching Haiku",
      )
    }

    return {
      model: newest,
      isFromList: true,
      note: `Model ${newest} taken from the ` +
        "model list.",
    }
  } catch (error) {
    return useFallback(
      "the model list could not be loaded",
    )
  }
}

// Made once per started function instance
let cachedChoice: Promise<ModelChoice> | null = null

export function chooseModel() {
  cachedChoice ??= findModel()

  return cachedChoice
}
