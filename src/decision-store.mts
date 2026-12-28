import { getStore } from "@netlify/blobs"

const COMMENT_START_LENGTH = 40
const KEY_PART_SEPARATOR = " - "

export interface Decision {
  commentId: string
  postUrl: string
  text: string
  isSpam: boolean
  hidden: boolean
  reason: string
}

function openDecisionStore() {
  return getStore({ name: "comment-decisions", consistency: "strong" })
}

function buildBlobKey(decision: Decision) {
  const status = decision.hidden ? "HIDDEN" : decision.isSpam ? "TO_HIDE" : "KEPT"
  const quotedStart = decision.text.slice(0, COMMENT_START_LENGTH).replaceAll('"', '\\"')

  return [decision.postUrl, `${status}: "${quotedStart}"`, decision.commentId].join(KEY_PART_SEPARATOR)
}

export async function listCheckedCommentIds() {
  const { blobs } = await openDecisionStore().list()
  const checkedCommentIds = new Set<string>()

  for (const blob of blobs) {
    checkedCommentIds.add(blob.key.split(KEY_PART_SEPARATOR).at(-1)!)
  }

  return checkedCommentIds
}

export async function saveDecision(decision: Decision) {
  await openDecisionStore().set(buildBlobKey(decision), decision.reason)
}
