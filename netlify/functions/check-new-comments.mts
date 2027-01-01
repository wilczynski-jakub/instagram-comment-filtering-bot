import type { Config } from "@netlify/functions"

import {
  backfillCommentDates,
  checkPlatform,
} from "../../src/check-comments.mts"

import type { CheckContext, Platform } from "../../src/check-comments.mts"
import { listCheckedCommentIds, loadDecisionLog, recordBotRun } from "../../src/decision-store.mts"
import { createFacebookPlatform } from "../../src/facebook-api.mts"
import { createInstagramPlatform } from "../../src/instagram-api.mts"
import { readOptions, readResetDate } from "../../src/read-moderation-rules.mts"
import type {
  BotOptions,
  OptionName,
} from "../../src/read-moderation-rules.mts"
import { chooseModel } from "../../src/choose-model.mts"
import {
  ExplainedError,
  explainPlatformError,
} from "../../src/explain-error.mts"
import { summarizeProblems } from "../../src/summarize-run.mts"
import {
  addRunEvent,
  addRunProblem,
  buildRunRecord,
  buildUnfinishedRecord,
  countTimeLimitRunsInRow,
  createRunReport,
  describeRunInCode,
  saveRunRecord,
} from "../../src/run-log.mts"
import type { RunReport } from "../../src/run-log.mts"

const TIME_BUDGET_MS = 8000
const TIME_LIMIT_PROBLEM_RUNS = 3

// Catches everything, so that a failure of one platform does not stop the other.
// Returns the platform only when its check
// worked, so older dates are asked for
// only where the API works.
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

      return null
    }

    await checkPlatform(platform, context)

    return platform
  } catch (error) {
    const { text, todo } =
      explainPlatformError(name, error)

    addRunProblem(
      context.report,
      text,
      todo,
      error,
    )

    return null
  }
}

// An option that could not be read from
// the document is a problem. The default
// value is used instead.
function reportUnreadOptions(
  report: RunReport,
  options: BotOptions,
) {
  const unread = Object.keys(options.values)
    .filter((name) => !options.fromDocument
      .includes(name as OptionName))

  if (unread.length === 0) {
    return
  }

  const list = unread.join(", ")

  addRunProblem(
    report,
    "Options not read from the " +
      `document: ${list}. Default ` +
      "values were used.",
    "In the OPTIONS table put the name " +
      "in the first column and a whole " +
      "number in the second column. " +
      "Posts: at most 100.",
    new Error(`Unread options: ${list}`),
  )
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
    .catch((error) => {
      throw new ExplainedError(
        "The rules document could not " +
          "be loaded, so nothing was " +
          "checked.",
        "Check the RULES_DOCUMENT_URL " +
          "setting and that the document " +
          "can be opened by anyone with " +
          "the link.",
        error,
      )
    })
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

  const options = await readOptions()

  reportUnreadOptions(report, options)

  const context = {
    decisions,
    checkedCommentIds,
    isHidingEnabled,
    deadline,
    lastRunAt,
    report,
  }

  const {
    INSTAGRAM_MAX_POSTS,
    INSTAGRAM_MAX_COMMENTS_PER_POST,
    FACEBOOK_MAX_POSTS,
    FACEBOOK_MAX_COMMENTS_PER_POST,
  } = options.values

  const instagram =
    await checkPlatformSafely(
      "Instagram",
      () => createInstagramPlatform(
        INSTAGRAM_MAX_POSTS,
        INSTAGRAM_MAX_COMMENTS_PER_POST,
      ),
      context,
    )

  const facebook =
    await checkPlatformSafely(
      "Facebook",
      () => createFacebookPlatform(
        FACEBOOK_MAX_POSTS,
        FACEBOOK_MAX_COMMENTS_PER_POST,
      ),
      context,
    )

  // Older decisions only after both
  // platforms checked new comments
  const checked = [instagram, facebook]
  for (const platform of checked) {
    if (platform === null) {
      continue
    }

    await backfillCommentDates(
      platform,
      context,
    )
  }
}

// Running out of time once in a while is
// normal. Only several runs in a row are
// a problem.
async function judgeTimeLimit(
  report: RunReport,
) {
  if (!report.timeLimitHit) {
    return
  }

  const inRow = await countTimeLimitRunsInRow(
    report.startedAt,
  )

  if (inRow < TIME_LIMIT_PROBLEM_RUNS) {
    addRunEvent(
      report,
      "info",
      "Time ran out, so the rest waits " +
        "for the next run. When this " +
        "happens sometimes, it is normal. " +
        "It is a problem only when it " +
        "happens often, a few times in " +
        "a row.",
    )

    return
  }

  addRunProblem(
    report,
    `Time ran out in ${inRow} runs in a ` +
      "row, so some comments wait longer " +
      "than usual.",
    "If this keeps happening, tell a " +
      "developer.",
    new Error("Time budget used up"),
  )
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
    await judgeTimeLimit(report)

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

function describeRunFailure(error: unknown) {
  if (error instanceof ExplainedError) {
    return error.explanation
  }

  return {
    text: "The run stopped because of an " +
      "unexpected problem.",
    todo: "If this keeps happening, show " +
      "the technical details to a developer.",
  }
}

export default async () => {
  const startedAt = new Date()
  const report = createRunReport(startedAt)

  await saveUnfinishedRun(startedAt)

  try {
    await runChecks(report, startedAt)
  } catch (error) {
    const { text, todo } =
      describeRunFailure(error)

    addRunProblem(report, text, todo, error)
  } finally {
    await saveFinishedRun(report)
  }
}

export const config: Config = {
  schedule: "*/5 * * * *",
}
