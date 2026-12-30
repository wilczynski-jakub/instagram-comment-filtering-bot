import { classifyWithClaude } from "./classify-with-claude.mts"
import { recordBotRun, recordDecision } from "./decision-store.mts"
import type { StoredDecision } from "./decisions-page.mts"
import { readModerationRuleSections } from "./read-moderation-rules.mts"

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
}

async function processComment(platform: Platform, comment: Comment, post: Post, context: CheckContext) {
  const moderationRules = await readModerationRuleSections()
  const verdict = await classifyWithClaude(comment.text, moderationRules)
  const wasAlreadyHidden = comment.hidden === true
  const shouldHide = verdict.isSpam && context.isHidingEnabled && !wasAlreadyHidden

  if (shouldHide) {
    await platform.hideComment(comment.id)
  }

  await recordDecision(context.decisions, {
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
  }, context.lastRunAt)
  console.log(`${platform.name} comment ${comment.id}: spam=${verdict.isSpam}, hidden=${shouldHide}, already hidden=${wasAlreadyHidden}`)
}

async function checkPost(
  platform: Platform,
  post: Post,
  context: CheckContext,
) {
  const comments = await platform.listComments(post.id)
  console.log(
    `${platform.name} post ${post.id}: ` +
      `${comments.length} comments visible to the API`,
  )

  for (const comment of comments) {
    if (Date.now() > context.deadline) {
      console.log("Time budget used up, the rest waits for the next run")
      return
    }

    const isOwn = comment.authorId === platform.ownAuthorId

    if (isOwn || context.checkedCommentIds.has(comment.id)) {
      continue
    }

    try {
      await processComment(platform, comment, post, context)
    } catch (error) {
      console.error(
        `${platform.name} comment ${comment.id} stays unchecked:`,
        error,
      )
    }
  }
}

export async function checkPlatform(
  platform: Platform,
  context: CheckContext,
) {
  for (const post of await platform.listRecentPosts()) {
    await checkPost(platform, post, context)
  }
}
