import { getStore } from "@netlify/blobs"
import { formatKyivDateText, parseDateText } from "./date-text.mts"

const COMMENT_START_LENGTH = 40
const KEY_PART_SEPARATOR = " - "
const ALREADY_HIDDEN_NOTE = "The comment was already hidden when the bot checked it, so the bot did not change it."
const HIDING_OFF_NOTE = "The comment was not hidden, because HIDE_COMMENTS is not set to true."

export interface Decision {
  commentId: string
  postUrl: string
  text: string
  isSpam: boolean
  hidden: boolean
  wasAlreadyHidden: boolean
  reason: string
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

function buildBlobKey(decision: Decision) {
  const status = describeStatus(decision)
  const quotedStart = decision.text.slice(0, COMMENT_START_LENGTH).replaceAll('"', '\\"')

  return [
    formatKyivDateText(decision.decidedAt),
    decision.postUrl,
    `${status}: "${quotedStart}"`,
    decision.commentId,
  ].join(KEY_PART_SEPARATOR)
}

function buildBlobContent(decision: Decision) {
  if (decision.wasAlreadyHidden) {
    return `${decision.reason}\n\n${ALREADY_HIDDEN_NOTE}`
  }

  if (decision.isSpam && !decision.hidden) {
    return `${decision.reason}\n\n${HIDING_OFF_NOTE}`
  }

  return decision.reason
}

function isMadeBefore(blobKey: string, resetDate: Date) {
  const decidedAt = parseDateText(blobKey.split(KEY_PART_SEPARATOR)[0])

  return decidedAt === null || decidedAt < resetDate
}

export async function listDecisionKeys(resetDate: Date | null) {
  const { blobs } = await openDecisionStore().list()
  const checkedCommentIds = new Set<string>()
  const resetKeysByCommentId = new Map<string, string>()

  for (const blob of blobs) {
    const commentId = blob.key.split(KEY_PART_SEPARATOR).at(-1)!

    if (resetDate && isMadeBefore(blob.key, resetDate)) {
      resetKeysByCommentId.set(commentId, blob.key)
    } else {
      checkedCommentIds.add(commentId)
    }
  }

  return { checkedCommentIds, resetKeysByCommentId }
}

export async function saveDecision(decision: Decision, resetKey?: string) {
  const store = openDecisionStore()
  const blobKey = buildBlobKey(decision)
  await store.set(blobKey, buildBlobContent(decision))

  if (resetKey && resetKey !== blobKey) {
    await store.delete(resetKey)
  }
}
