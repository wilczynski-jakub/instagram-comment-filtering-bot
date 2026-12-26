import { getStore } from "@netlify/blobs"

export interface Decision {
  commentId: string
  text: string
  username?: string
  isSpam: boolean
  decidedBy: "claude"
  reason: string
  hidden: boolean
  decidedAt: string
}

function openDecisionStore() {
  return getStore({ name: "comment-decisions", consistency: "strong" })
}

export async function isAlreadyChecked(commentId: string) {
  const entry = await openDecisionStore().getMetadata(commentId)

  return entry !== null
}

export async function saveDecision(decision: Decision) {
  await openDecisionStore().setJSON(decision.commentId, decision)
}
