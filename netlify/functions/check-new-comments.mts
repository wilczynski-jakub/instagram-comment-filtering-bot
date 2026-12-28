import type { Config } from "@netlify/functions"
import { classifyWithClaude } from "../../src/classify-with-claude.mts"
import { listDecisionKeys, saveDecision } from "../../src/decision-store.mts"
import { readRequiredSetting } from "../../src/environment.mts"
import { hideComment, listComments, listRecentPosts } from "../../src/instagram-api.mts"
import type { InstagramComment, InstagramPost } from "../../src/instagram-api.mts"
import { readResetDate } from "../../src/read-moderation-rules.mts"

const TIME_BUDGET_MS = 18000

type DecisionKeys = Awaited<ReturnType<typeof listDecisionKeys>>

async function processComment(
  comment: InstagramComment,
  postUrl: string,
  resetKey: string | undefined,
  accessToken: string,
  isHidingEnabled: boolean,
) {
  const verdict = await classifyWithClaude(comment.text)
  const wasAlreadyHidden = comment.hidden === true
  const shouldHide = verdict.isSpam && isHidingEnabled && !wasAlreadyHidden

  if (shouldHide) {
    await hideComment(comment.id, accessToken)
  }

  await saveDecision({
    commentId: comment.id,
    postUrl,
    text: comment.text,
    ...verdict,
    hidden: shouldHide,
    wasAlreadyHidden,
    decidedAt: new Date(),
  }, resetKey)
  console.log(`Comment ${comment.id}: spam=${verdict.isSpam}, hidden=${shouldHide}, already hidden=${wasAlreadyHidden}`)
}

async function checkPost(
  post: InstagramPost,
  decisionKeys: DecisionKeys,
  accessToken: string,
  ownUsername: string,
  isHidingEnabled: boolean,
  deadline: number,
) {
  const comments = await listComments(post.id, accessToken)
  console.log(`Post ${post.id}: ${comments.length} comments visible to the API`)

  for (const comment of comments) {
    if (Date.now() > deadline) {
      console.log("Time budget used up, the rest waits for the next run")
      return
    }

    if (comment.username === ownUsername || decisionKeys.checkedCommentIds.has(comment.id)) {
      continue
    }

    const resetKey = decisionKeys.resetKeysByCommentId.get(comment.id)

    try {
      await processComment(comment, post.permalink, resetKey, accessToken, isHidingEnabled)
    } catch (error) {
      console.error(`Comment ${comment.id} stays unchecked, retrying next run:`, error)
    }
  }
}

export default async () => {
  const accessToken = readRequiredSetting("INSTAGRAM_ACCESS_TOKEN")
  const accountId = readRequiredSetting("INSTAGRAM_ACCOUNT_ID")
  const ownUsername = readRequiredSetting("INSTAGRAM_USERNAME")
  const isHidingEnabled = Netlify.env.get("HIDE_COMMENTS") === "true"
  const deadline = Date.now() + TIME_BUDGET_MS
  const resetDate = await readResetDate()
  const decisionKeys = await listDecisionKeys(resetDate)
  console.log(`Hiding is ${isHidingEnabled ? "on" : "off (trial mode)"}, reset date: ${resetDate?.toISOString() ?? "none"}`)

  for (const post of await listRecentPosts(accountId, accessToken)) {
    await checkPost(post, decisionKeys, accessToken, ownUsername, isHidingEnabled, deadline)
  }
}

export const config: Config = {
  schedule: "*/5 * * * *",
}
