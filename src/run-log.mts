import { getStore } from "@netlify/blobs"

const RUN_LOG_BLOB_KEY = "RUN_LOG.json"
const RUN_LOG_LIMIT = 300

export type RunEventLevel = "info" | "warn"

export interface RunEvent {
  time: string
  level: RunEventLevel
  text: string
}

export interface RunPost {
  platform: string
  postUrl: string
  postCaption: string | null
  newComments: number
  result: string
}

export interface RunReport {
  startedAt: Date
  events: RunEvent[]
  posts: RunPost[]
  commentIdsByPlatform:
    Record<string, string[]>
  hiddenCount: number
  timeLimitHit: boolean
  problemTexts: string[]
  todos: string[]
  technicalDetails: string[]
}

export interface RunRecord {
  startedAt: string
  durationMs: number | null
  status: "OK" | "PROBLEM"
  summary: string
  todo: string | null
  events: RunEvent[]
  posts: RunPost[]
  commentIds: string[]
  timeLimitHit: boolean
  technicalDetails: string | null
}

export interface RunLog {
  runs: RunRecord[]
}

export function createRunReport(
  startedAt: Date,
): RunReport {
  return {
    startedAt,
    events: [],
    posts: [],
    commentIdsByPlatform: {},
    hiddenCount: 0,
    timeLimitHit: false,
    problemTexts: [],
    todos: [],
    technicalDetails: [],
  }
}

function formatKyivTime(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Kyiv",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date)
}

export function addRunEvent(
  report: RunReport,
  level: RunEventLevel,
  text: string,
) {
  report.events.push({
    time: formatKyivTime(new Date()),
    level,
    text,
  })
}

export function addRunProblem(
  report: RunReport,
  text: string,
  todo: string | null,
  error: unknown,
) {
  const details = error instanceof Error
    ? String(error.stack ?? error)
    : String(error)

  addRunEvent(report, "warn", text)
  report.technicalDetails.push(details)

  // The same problem is told only once
  if (!report.problemTexts.includes(text)) {
    report.problemTexts.push(text)
  }

  if (todo !== null && !report.todos.includes(todo)) {
    report.todos.push(todo)
  }
}

export function addRunPost(
  report: RunReport,
  post: RunPost,
) {
  report.posts.push(post)
}

export function addJudgedComment(
  report: RunReport,
  platform: string,
  commentId: string,
  wasHidden: boolean,
) {
  const ids = report.commentIdsByPlatform

  ids[platform] ??= []
  ids[platform].push(commentId)

  if (wasHidden) {
    report.hiddenCount += 1
  }
}

function countJudgedComments(
  report: RunReport,
) {
  return Object.values(
    report.commentIdsByPlatform,
  ).flat().length
}

function describePlatformCounts(
  report: RunReport,
) {
  const entries = Object.entries(
    report.commentIdsByPlatform,
  ).sort()

  return entries
    .map(([name, ids]) =>
      `${ids.length} ${name}`)
    .join(", ")
}

export function describeRunInCode(
  report: RunReport,
) {
  const judged = countJudgedComments(report)
  const noun = judged === 1
    ? "comment"
    : "comments"
  const counts = describePlatformCounts(report)
  const checked = judged === 0
    ? "No new comments were judged."
    : `Checked ${judged} new ${noun} ` +
      `(${counts}). ` +
      `Hid ${report.hiddenCount}.`

  if (report.problemTexts.length === 0) {
    return judged === 0
      ? "No new comments."
      : checked
  }

  const problems = report.problemTexts.join(" ")

  return `${problems} ${checked}`
}

export function buildRunRecord(
  report: RunReport,
  summary: string,
): RunRecord {
  const hasProblems =
    report.problemTexts.length > 0
  const details = report.technicalDetails

  return {
    startedAt: report.startedAt.toISOString(),
    durationMs: Date.now() -
      report.startedAt.getTime(),
    status: hasProblems ? "PROBLEM" : "OK",
    summary,
    todo: report.todos.join(" ") || null,
    events: report.events,
    posts: report.posts,
    commentIds: Object.values(
      report.commentIdsByPlatform,
    ).flat(),
    timeLimitHit: report.timeLimitHit,
    technicalDetails: details.length > 0
      ? details.join("\n\n")
      : null,
  }
}

// Saved when a run starts. If the run is
// killed, this record is what stays.
export function buildUnfinishedRecord(
  startedAt: Date,
): RunRecord {
  return {
    startedAt: startedAt.toISOString(),
    durationMs: null,
    status: "PROBLEM",
    summary: "This run did not finish. " +
      "It was probably stopped because " +
      "it took too long.",
    todo: "If this keeps happening, tell " +
      "a developer.",
    events: [],
    posts: [],
    commentIds: [],
    timeLimitHit: false,
    technicalDetails: null,
  }
}

function openRunLogStore() {
  return getStore({
    name: "comment-decisions",
    consistency: "strong",
  })
}

export async function loadRunLog() {
  const runLog: RunLog | null =
    await openRunLogStore().get(
      RUN_LOG_BLOB_KEY,
      { type: "json" },
    )

  return runLog ?? { runs: [] }
}

// Counts this run and the runs right
// before it that ran out of time
export async function countTimeLimitRunsInRow(
  startedAt: Date,
) {
  const { runs } = await loadRunLog()
  const thisRun = startedAt.toISOString()
  const earlierRuns = runs.filter(
    (run) => run.startedAt !== thisRun,
  )
  let count = 1

  for (const run of earlierRuns) {
    if (!run.timeLimitHit) {
      break
    }

    count += 1
  }

  return count
}

// Newest run first, oldest runs are dropped.
// A record with the same start replaces
// the earlier record of that run.
export async function saveRunRecord(
  record: RunRecord,
) {
  const { runs } = await loadRunLog()
  const otherRuns = runs.filter(
    (run) => run.startedAt !== record.startedAt,
  )
  const newRuns = [record, ...otherRuns]
    .slice(0, RUN_LOG_LIMIT)

  await openRunLogStore().setJSON(
    RUN_LOG_BLOB_KEY,
    { runs: newRuns },
  )
}
