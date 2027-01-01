import type { Config } from "@netlify/functions"
import { checkPlatform } from "../../src/check-comments.mts"
import type { CheckContext, Platform } from "../../src/check-comments.mts"
import { listCheckedCommentIds, loadDecisionLog, recordBotRun } from "../../src/decision-store.mts"
import { createFacebookPlatform } from "../../src/facebook-api.mts"
import { createInstagramPlatform } from "../../src/instagram-api.mts"
import { readResetDate } from "../../src/read-moderation-rules.mts"
import { chooseModel } from "../../src/choose-model.mts"
import { explainPlatformError } from "../../src/explain-error.mts"
import { summarizeProblems } from "../../src/summarize-run.mts"
import {
  addRunEvent,
  addRunProblem,
  buildRunRecord,
  buildUnfinishedRecord,
  createRunReport,
  describeRunInCode,
  saveRunRecord,
} from "../../src/run-log.mts"
import type { RunReport } from "../../src/run-log.mts"

const TIME_BUDGET_MS = 8000

// Catches everything, so that a failure of one platform does not stop the other
async function checkPlatformSafely(
  name: Platform["name"],
  createPlatform: () => Platform | null,
  context: CheckContext,
) {
  try {
    const platform = createPlatform()

    if (platform === null) {
      addRunEvent(
        context.report,
        "info",
        `${name} is not set up, skipped.`,
      )

      return
    }

    await checkPlatform(platform, context)
  } catch (error) {
    const { text, todo } =
      explainPlatformError(name, error)

    addRunProblem(
      context.report,
      text,
      todo,
      error,
    )
  }
}

async function runChecks(
  report: RunReport,
  lastRunAt: Date,
) {
  const isHidingEnabled = Netlify.env.get("HIDE_COMMENTS") === "true"
  const deadline = Date.now() + TIME_BUDGET_MS
  const { decisions } = await loadDecisionLog()
  await recordBotRun(decisions, lastRunAt)
  const resetDate = await readResetDate()
  const checkedCommentIds = listCheckedCommentIds(decisions, resetDate)

  addRunEvent(
    report,
    "info",
    isHidingEnabled
      ? "Hiding is on."
      : "Hiding is off (trial mode).",
  )

  const modelChoice = await chooseModel()

  addRunEvent(report, "info", modelChoice.note)

  const context = {
    decisions,
    checkedCommentIds,
    isHidingEnabled,
    deadline,
    lastRunAt,
    report,
  }

  await checkPlatformSafely("Instagram", createInstagramPlatform, context)
  await checkPlatformSafely("Facebook", createFacebookPlatform, context)
}

// Claude writes the summary only when there
// were problems. Never throws.
async function chooseSummary(
  report: RunReport,
) {
  const codeSummary = describeRunInCode(report)

  if (report.problemTexts.length === 0) {
    return codeSummary
  }

  try {
    return await summarizeProblems(report)
  } catch (error) {
    addRunEvent(
      report,
      "info",
      "The summary was written by the " +
        "program, not by Claude.",
    )

    return codeSummary
  }
}

// Never throws: the log must not break the run
async function saveFinishedRun(
  report: RunReport,
) {
  try {
    const summary = await chooseSummary(report)
    const record = buildRunRecord(report, summary)

    await saveRunRecord(record)
  } catch (error) {
    console.error("Could not save the run log:", error)
  }
}

// Never throws. If the run is killed, this
// record is what the page shows.
async function saveUnfinishedRun(
  startedAt: Date,
) {
  try {
    const record = buildUnfinishedRecord(startedAt)

    await saveRunRecord(record)
  } catch (error) {
    console.error("Could not save the start:", error)
  }
}

export default async () => {
  const startedAt = new Date()
  const report = createRunReport(startedAt)

  await saveUnfinishedRun(startedAt)

  try {
    await runChecks(report, startedAt)
  } catch (error) {
    addRunProblem(
      report,
      "The run stopped because of an " +
        "unexpected problem.",
      "If this keeps happening, show the " +
        "technical details to a developer.",
      error,
    )
  } finally {
    await saveFinishedRun(report)
  }
}

export const config: Config = {
  schedule: "*/5 * * * *",
}
