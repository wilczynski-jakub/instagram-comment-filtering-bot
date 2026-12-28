import type { Config } from "@netlify/functions"
import { classifyWithClaude } from "../../src/classify-with-claude.mts"
import { listCheckedCommentIds, loadDecisions, recordDecision } from "../../src/decision-store.mts"
import type { StoredDecision } from "../../src/decisions-page.mts"
import { readRequiredSetting } from "../../src/environment.mts"
import { hideComment, listComments, listRecentPosts } from "../../src/instagram-api.mts"
import type { InstagramComment, InstagramPost } from "../../src/instagram-api.mts"
import { readResetDate } from "../../src/read-moderation-rules.mts"

const TIME_BUDGET_MS = 18000

async function processComment(
  comment: InstagramComment,
  post: InstagramPost,
  decisions: StoredDecision[],
  accessToken: string,
  isHidingEnabled: boolean,
) {
  const verdict = await classifyWithClaude(comment.text)
  const wasAlreadyHidden = comment.hidden === true
  const shouldHide = verdict.isSpam && isHidingEnabled && !wasAlreadyHidden

  if (shouldHide) {
    await hideComment(comment.id, accessToken)
  }

  await recordDecision(decisions, {
    commentId: comment.id,
    postUrl: post.permalink,
    postCaption: post.caption,
    text: comment.text,
    ...verdict,
    hidden: shouldHide,
    wasAlreadyHidden,
    decidedAt: new Date(),
  })
  console.log(`Comment ${comment.id}: spam=${verdict.isSpam}, hidden=${shouldHide}, already hidden=${wasAlreadyHidden}`)
}

async function checkPost(
  post: InstagramPost,
  decisions: StoredDecision[],
  checkedCommentIds: Set<string>,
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

    if (comment.username === ownUsername || checkedCommentIds.has(comment.id)) {
      continue
    }

    try {
      await processComment(comment, post, decisions, accessToken, isHidingEnabled)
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
  const decisions = await loadDecisions()
  const checkedCommentIds = listCheckedCommentIds(decisions, resetDate)
  console.log(`Hiding is ${isHidingEnabled ? "on" : "off (trial mode)"}, reset date: ${resetDate?.toISOString() ?? "none"}`)

  for (const post of await listRecentPosts(accountId, accessToken)) {
    await checkPost(post, decisions, checkedCommentIds, accessToken, ownUsername, isHidingEnabled, deadline)
  }
}

export const config: Config = {
  schedule: "*/5 * * * *",
}
