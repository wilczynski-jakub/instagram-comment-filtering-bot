import { classifyWithClaude } from "./classify-with-claude.mts"
import { recordBotRun, recordDecision } from "./decision-store.mts"
import type { StoredDecision } from "./decision-store.mts"
import { ExplainedError } from "./explain-error.mts"
import { readModerationRuleSections } from "./read-moderation-rules.mts"
import {
  addJudgedComment,
  addRunEvent,
  addRunPost,
  addRunProblem,
} from "./run-log.mts"
import type { RunReport } from "./run-log.mts"

const COMMENTS_PER_BATCH = 3

export interface Post {
  id: string
  permalink: string
  caption: string | null
}

export interface Comment {
  id: string
  text: string
  authorId?: string
  hidden?: boolean
}

export interface Platform {
  name: "Instagram" | "Facebook"
  ownAuthorId: string
  listRecentPosts(): Promise<Post[]>
  listComments(postId: string): Promise<Comment[]>
  hideComment(commentId: string): Promise<void>
}

export interface CheckContext {
  decisions: StoredDecision[]
  checkedCommentIds: Set<string>
  isHidingEnabled: boolean
  deadline: number
  lastRunAt: Date
  report: RunReport
}

// Turns any failure of the step into an
// error that has a plain explanation
async function explainFailure<T>(
  step: () => Promise<T>,
  text: string,
  todo: string | null,
) {
  try {
    return await step()
  } catch (error) {
    throw new ExplainedError(text, todo, error)
  }
}

async function processComment(platform: Platform, comment: Comment, post: Post, context: CheckContext) {
  const moderationRules = await explainFailure(
    readModerationRuleSections,
    "The rules document could not be " +
      "loaded, so comments were not " +
      "judged.",
    "Check the RULES_DOCUMENT_URL setting " +
      "and that the document can be " +
      "opened by anyone with the link.",
  )
  const verdict = await classifyWithClaude(comment.text, moderationRules)
  const wasAlreadyHidden = comment.hidden === true
  const shouldHide = verdict.isSpam && context.isHidingEnabled && !wasAlreadyHidden

  if (shouldHide) {
    await explainFailure(
      () => platform.hideComment(comment.id),
      `${platform.name}: a comment was ` +
        "judged as spam but could not be " +
        "hidden. It is tried again in the " +
        "next run.",
      null,
    )
  }

  const decision = {
    platform: platform.name,
    commentId: comment.id,
    postUrl: post.permalink,
    postCaption: post.caption,
    text: comment.text,
    ...verdict,
    moderationRules,
    hidden: shouldHide,
    wasAlreadyHidden,
    decidedAt: new Date(),
  }

  await explainFailure(
    () => recordDecision(
      context.decisions,
      decision,
      context.lastRunAt,
    ),
    `${platform.name}: a comment was ` +
      "judged but the decision could not " +
      "be saved. It is judged again in " +
      "the next run.",
    null,
  )

  addJudgedComment(
    context.report,
    platform.name,
    comment.id,
    shouldHide,
  )
}

function describeCommentFailure(
  platformName: string,
  error: unknown,
) {
  if (error instanceof ExplainedError) {
    return error.explanation
  }

  return {
    text: `${platformName}: one comment ` +
      "could not be judged. It is tried " +
      "again in the next run.",
    todo: null,
  }
}

// Never throws, so one failed comment does not stop the others in its batch
async function processCommentSafely(platform: Platform, comment: Comment, post: Post, context: CheckContext) {
  try {
    await processComment(platform, comment, post, context)

    return true
  } catch (error) {
    const { text, todo } =
      describeCommentFailure(
        platform.name,
        error,
      )

    addRunProblem(
      context.report,
      text,
      todo,
      error,
    )

    return false
  }
}

function listCommentsToCheck(platform: Platform, comments: Comment[], context: CheckContext) {
  return comments.filter((comment) => comment.authorId !== platform.ownAuthorId && !context.checkedCommentIds.has(comment.id))
}

function describePostResult(
  failedCount: number,
  waitingCount: number,
) {
  const parts: string[] = []

  if (failedCount > 0) {
    parts.push(`${failedCount} not judged`)
  }

  if (waitingCount > 0) {
    parts.push(`${waitingCount} wait for the next run`)
  }

  return parts.join(", ") || "Checked"
}

async function checkPost(
  platform: Platform,
  post: Post,
  context: CheckContext,
) {
  const comments = await platform.listComments(post.id)
  const commentsToCheck = listCommentsToCheck(platform, comments, context)
  let failedCount = 0
  let waitingCount = commentsToCheck.length

  for (let start = 0; start < commentsToCheck.length; start += COMMENTS_PER_BATCH) {
    if (Date.now() > context.deadline) {
      break
    }

    const batch = commentsToCheck.slice(start, start + COMMENTS_PER_BATCH)
    const results = await Promise.all(
      batch.map((comment) =>
        processCommentSafely(
          platform,
          comment,
          post,
          context,
        ),
      ),
    )

    failedCount += results
      .filter((isDone) => !isDone)
      .length
    waitingCount -= batch.length
  }

  if (waitingCount > 0) {
    context.report.timeLimitHit = true
  }

  addRunPost(context.report, {
    platform: platform.name,
    postUrl: post.permalink,
    postCaption: post.caption,
    newComments: commentsToCheck.length,
    result: describePostResult(
      failedCount,
      waitingCount,
    ),
  })
}

// Never throws, so one broken post does
// not stop the other posts
async function checkPostSafely(
  platform: Platform,
  post: Post,
  context: CheckContext,
) {
  try {
    await checkPost(platform, post, context)
  } catch (error) {
    addRunProblem(
      context.report,
      `${platform.name}: one post could ` +
        "not be checked. The other posts " +
        "were checked.",
      null,
      error,
    )

    addRunPost(context.report, {
      platform: platform.name,
      postUrl: post.permalink,
      postCaption: post.caption,
      newComments: 0,
      result: "Could not be checked",
    })
  }
}

export async function checkPlatform(
  platform: Platform,
  context: CheckContext,
) {
  const posts = await platform.listRecentPosts()

  for (const post of posts) {
    await checkPostSafely(platform, post, context)
  }

  const newComments = context.report.posts
    .filter((it) => it.platform === platform.name)
    .reduce((sum, it) => sum + it.newComments, 0)

  addRunEvent(
    context.report,
    "info",
    `${platform.name}: looked at ` +
      `${posts.length} posts, ` +
      `${newComments} new comments.`,
  )
}
