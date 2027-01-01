import { getStore } from "@netlify/blobs"
import { formatKyivDateText } from "./date-text.mts"
import { readDecisionLogFromHtml } from "./html-decision-report.mts"
import type { ModerationRuleSections } from "./read-moderation-rules.mts"

const DECISIONS_BLOB_KEY = "COMMENTS_DECISIONS.json"
const HTML_REPORT_BLOB_KEYS = ["COMMENTS_DECISIONS.html", "decisions.html"]
const ALREADY_HIDDEN_NOTE = "The comment was already hidden when the bot checked it, so the bot did not change it."
const HIDING_OFF_NOTE = "The comment was not hidden, because HIDE_COMMENTS is not set to true."

export interface Decision {
  platform: string
  commentId: string
  postUrl: string
  postCaption: string | null
  text: string
  isSpam: boolean
  hidden: boolean
  wasAlreadyHidden: boolean
  reason: string
  moderationRules: ModerationRuleSections
  decidedAt: Date
  commentCreatedAt: Date | null
  author: string | null
}

export interface StoredDecision {
  platform?: string
  commentId: string
  postUrl: string
  postCaption: string | null
  text: string
  status: string
  reason: string
  note: string | null
  moderationRules?: ModerationRuleSections
  decidedAt: string
  decidedAtText: string
  // Missing in decisions saved before the
  // comment date was stored. null means
  // the date is known to be unavailable.
  commentCreatedAt?: string | null
  commentCreatedAtText?: string | null
  // Instagram username or Facebook name.
  // Missing in older decisions, like the
  // comment date.
  author?: string | null
}

export interface DecisionLog {
  lastRunAt: string | null
  decisions: StoredDecision[]
}

function openDecisionStore() {
  return getStore({ name: "comment-decisions", consistency: "strong" })
}

function describeStatus(decision: Decision) {
  if (decision.wasAlreadyHidden || (decision.isSpam && !decision.hidden)) {
    return decision.isSpam ? "WOULD_HIDE" : "WOULD_KEEP"
  }

  return decision.hidden ? "HIDDEN" : "KEPT"
}

function describeNote(decision: Decision) {
  if (decision.wasAlreadyHidden) {
    return ALREADY_HIDDEN_NOTE
  }

  if (decision.isSpam && !decision.hidden) {
    return HIDING_OFF_NOTE
  }

  return null
}

export function setCommentDetails(
  decision: StoredDecision,
  createdAt: Date | null,
  author: string | null,
) {
  decision.commentCreatedAt =
    createdAt?.toISOString() ?? null

  decision.commentCreatedAtText = createdAt
    ? formatKyivDateText(createdAt)
    : null

  decision.author = author
}

// Decisions saved before the comment date
// was stored have no such field at all
export function listDecisionsWithoutDate(
  decisions: StoredDecision[],
  platformName: string,
) {
  // Decisions saved before Facebook
  // support have no platform: they all
  // came from Instagram
  const matching = decisions.filter(
    (decision) =>
      (decision.platform ?? "Instagram")
        === platformName,
  )

  return matching.filter(
    (decision) =>
      decision.commentCreatedAt
        === undefined,
  )
}

function toStoredDecision(decision: Decision): StoredDecision {
  const stored: StoredDecision = {
    platform: decision.platform,
    commentId: decision.commentId,
    postUrl: decision.postUrl,
    postCaption: decision.postCaption,
    text: decision.text,
    status: describeStatus(decision),
    reason: decision.reason,
    moderationRules: decision.moderationRules,
    note: describeNote(decision),
    decidedAt: decision.decidedAt.toISOString(),
    decidedAtText: formatKyivDateText(decision.decidedAt),
  }

  setCommentDetails(
    stored,
    decision.commentCreatedAt,
    decision.author,
  )

  return stored
}

async function loadHtmlDecisionLog(): Promise<DecisionLog> {
  const store = openDecisionStore()

  for (const blobKey of HTML_REPORT_BLOB_KEYS) {
    const page = await store.get(blobKey)

    if (page !== null) {
      return readDecisionLogFromHtml(page)
    }
  }

  return { lastRunAt: null, decisions: [] }
}

export async function loadDecisionLog(): Promise<DecisionLog> {
  const decisionLog: DecisionLog | null = await openDecisionStore().get(DECISIONS_BLOB_KEY, { type: "json" })

  return decisionLog ?? loadHtmlDecisionLog()
}

async function saveDecisionLog(decisions: StoredDecision[], lastRunAt: Date) {
  const decisionLog: DecisionLog = { lastRunAt: lastRunAt.toISOString(), decisions }
  await openDecisionStore().setJSON(DECISIONS_BLOB_KEY, decisionLog)
}

// Saves run one after another, because a slower earlier save finishing last would overwrite a newer one
let pendingSave: Promise<void> = Promise.resolve()

export function recordBotRun(decisions: StoredDecision[], lastRunAt: Date) {
  const save = pendingSave.then(() => saveDecisionLog(decisions, lastRunAt))
  pendingSave = save.catch(() => {})

  return save
}

export function listCheckedCommentIds(decisions: StoredDecision[], resetDate: Date | null) {
  const checkedCommentIds = new Set<string>()

  for (const decision of decisions) {
    if (resetDate === null || new Date(decision.decidedAt) >= resetDate) {
      checkedCommentIds.add(decision.commentId)
    }
  }

  return checkedCommentIds
}

// Replaces the comment's earlier decision in the list (if any) and rewrites the whole decision log
export async function recordDecision(decisions: StoredDecision[], decision: Decision, lastRunAt: Date) {
  const storedDecision = toStoredDecision(decision)
  const earlierIndex = decisions.findIndex((existing) => existing.commentId === decision.commentId)

  if (earlierIndex === -1) {
    decisions.push(storedDecision)
  } else {
    decisions[earlierIndex] = storedDecision
  }

  await recordBotRun(decisions, lastRunAt)
}
