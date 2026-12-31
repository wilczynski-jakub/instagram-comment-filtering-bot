import type { Config } from "@netlify/functions"
import { checkPlatform } from "../../src/check-comments.mts"
import type { CheckContext, Platform } from "../../src/check-comments.mts"
import { listCheckedCommentIds, loadDecisionLog, recordBotRun } from "../../src/decision-store.mts"
import { createFacebookPlatform } from "../../src/facebook-api.mts"
import { createInstagramPlatform } from "../../src/instagram-api.mts"
import { readResetDate } from "../../src/read-moderation-rules.mts"

const TIME_BUDGET_MS = 18000

// Catches everything, so that a failure of one platform does not stop the other
async function checkPlatformSafely(
  name: Platform["name"],
  createPlatform: () => Platform | null,
  context: CheckContext,
) {
  try {
    const platform = createPlatform()

    if (platform === null) {
      console.log(`${name} is not configured, skipping it`)
      return
    }

    await checkPlatform(platform, context)
  } catch (error) {
    console.error(`${name} check failed:`, error)
  }
}

export default async () => {
  const isHidingEnabled = Netlify.env.get("HIDE_COMMENTS") === "true"
  const deadline = Date.now() + TIME_BUDGET_MS
  const lastRunAt = new Date()
  const { decisions } = await loadDecisionLog()
  await recordBotRun(decisions, lastRunAt)
  const resetDate = await readResetDate()
  const checkedCommentIds = listCheckedCommentIds(decisions, resetDate)
  console.log(`Hiding is ${isHidingEnabled ? "on" : "off (trial mode)"}, reset date: ${resetDate?.toISOString() ?? "none"}`)

  const context = { decisions, checkedCommentIds, isHidingEnabled, deadline, lastRunAt }

  await checkPlatformSafely("Instagram", createInstagramPlatform, context)
  await checkPlatformSafely("Facebook", createFacebookPlatform, context)
}

export const config: Config = {
  schedule: "*/5 * * * *",
}
