import { getStore } from "@netlify/blobs"
import { formatKyivDateText } from "./date-text.mts"
import { buildDecisionsPage, readDecisionsFromPage } from "./decisions-page.mts"
import type { StoredDecision } from "./decisions-page.mts"
import type { ModerationRuleSections } from "./read-moderation-rules.mts"

const DECISIONS_BLOB_KEY = "COMMENTS_DECISIONS.html"
const LEGACY_DECISIONS_BLOB_KEY = "decisions.html"
const PAGE_CONTENT_TYPE = "text/html; charset=utf-8"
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

function toStoredDecision(decision: Decision): StoredDecision {
  return {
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
}

export async function loadDecisions() {
  const store = openDecisionStore()
  let page = await store.get(DECISIONS_BLOB_KEY)

  if (page === null) {
    page = await store.get(LEGACY_DECISIONS_BLOB_KEY)

    if (page !== null) {
      await store.set(DECISIONS_BLOB_KEY, page)
      await store.delete(LEGACY_DECISIONS_BLOB_KEY)
    }
  }

  return page === null ? [] : readDecisionsFromPage(page)
}

export function loadDecisionsPage() {
  return openDecisionStore().get(DECISIONS_BLOB_KEY)
}

async function writeDecisionsPage(decisions: StoredDecision[], lastRunAt: Date) {
  const page = new Blob([await buildDecisionsPage(decisions, lastRunAt)], { type: PAGE_CONTENT_TYPE })
  await openDecisionStore().set(DECISIONS_BLOB_KEY, page)
}

export async function recordBotRun(decisions: StoredDecision[], lastRunAt: Date) {
  await writeDecisionsPage(decisions, lastRunAt)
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

// Replaces the comment's earlier decision in the list (if any) and rewrites the whole page blob
export async function recordDecision(decisions: StoredDecision[], decision: Decision, lastRunAt: Date) {
  const storedDecision = toStoredDecision(decision)
  const earlierIndex = decisions.findIndex((existing) => existing.commentId === decision.commentId)

  if (earlierIndex === -1) {
    decisions.push(storedDecision)
  } else {
    decisions[earlierIndex] = storedDecision
  }

  await writeDecisionsPage(decisions, lastRunAt)
}
