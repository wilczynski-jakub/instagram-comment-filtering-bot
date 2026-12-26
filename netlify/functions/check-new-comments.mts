import type { Config } from "@netlify/functions"
import { classifyWithClaude } from "../../src/classify-with-claude.mts"
import { isAlreadyChecked, saveDecision } from "../../src/decision-store.mts"
import { readRequiredSetting } from "../../src/environment.mts"
import { hideComment, listComments, listRecentPostIds } from "../../src/instagram-api.mts"
import type { InstagramComment } from "../../src/instagram-api.mts"

const TIME_BUDGET_MS = 18000

async function processComment(comment: InstagramComment, accessToken: string, isHidingEnabled: boolean) {
  const verdict = await classifyWithClaude(comment.text)
  const shouldHide = verdict.isSpam && isHidingEnabled

  if (shouldHide) {
    await hideComment(comment.id, accessToken)
  }

  await saveDecision({
    commentId: comment.id,
    text: comment.text,
    username: comment.username,
    ...verdict,
    decidedBy: "claude",
    hidden: shouldHide,
    decidedAt: new Date().toISOString(),
  })
  console.log(`Comment ${comment.id}: spam=${verdict.isSpam}, hidden=${shouldHide}`)
}

async function checkPost(
  postId: string,
  accessToken: string,
  ownUsername: string,
  isHidingEnabled: boolean,
  deadline: number,
) {
  const comments = await listComments(postId, accessToken)
  console.log(`Post ${postId}: ${comments.length} comments visible to the API`)

  for (const comment of comments) {
    if (Date.now() > deadline) {
      console.log("Time budget used up, the rest waits for the next run")
      return
    }

    if (comment.username === ownUsername || comment.hidden || await isAlreadyChecked(comment.id)) {
      continue
    }

    try {
      await processComment(comment, accessToken, isHidingEnabled)
    } catch (error) {
      console.error(`Comment ${comment.id} stays visible, retrying next run:`, error)
    }
  }
}

export default async () => {
  const accessToken = readRequiredSetting("INSTAGRAM_ACCESS_TOKEN")
  const accountId = readRequiredSetting("INSTAGRAM_ACCOUNT_ID")
  const ownUsername = readRequiredSetting("INSTAGRAM_USERNAME")
  const isHidingEnabled = Netlify.env.get("HIDE_COMMENTS") === "true"
  const deadline = Date.now() + TIME_BUDGET_MS
  console.log(`Hiding is ${isHidingEnabled ? "on" : "off (trial mode)"}`)

  for (const postId of await listRecentPostIds(accountId, accessToken)) {
    await checkPost(postId, accessToken, ownUsername, isHidingEnabled, deadline)
  }
}

export const config: Config = {
  schedule: "*/5 * * * *",
}
