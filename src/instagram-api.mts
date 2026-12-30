import type { Platform } from "./check-comments.mts"
import { readRequiredSetting } from "./environment.mts"
import { callGraphApi } from "./graph-api.mts"

const RECENT_POSTS_LIMIT = 10
const COMMENTS_PER_POST_LIMIT = 50

export interface InstagramPost {
  id: string
  permalink: string
  caption: string | null
}

export interface InstagramComment {
  id: string
  text: string
  username?: string
  timestamp: string
  hidden?: boolean
  replies?: { data: InstagramComment[] }
}

export async function listRecentPosts(accountId: string, accessToken: string): Promise<InstagramPost[]> {
  const page = await callGraphApi(`${accountId}/media?fields=id,permalink,caption&limit=${RECENT_POSTS_LIMIT}`, accessToken)

  return page.data.map((post: InstagramPost) => ({
    id: post.id,
    permalink: post.permalink.replace(/\/$/, ""),
    caption: post.caption ?? null,
  }))
}

export async function listComments(postId: string, accessToken: string): Promise<InstagramComment[]> {
  const commentFields = "id,text,username,timestamp,hidden"
  const fields = `${commentFields},replies{${commentFields}}`
  const page = await callGraphApi(
    `${postId}/comments?fields=${encodeURIComponent(fields)}&limit=${COMMENTS_PER_POST_LIMIT}`,
    accessToken,
  )

  return page.data.flatMap((comment: InstagramComment) => [comment, ...(comment.replies?.data ?? [])])
}

export async function hideComment(commentId: string, accessToken: string) {
  await callGraphApi(`${commentId}?hide=true`, accessToken, { method: "POST" })
}

export function createInstagramPlatform(): Platform {
  const accessToken = readRequiredSetting("INSTAGRAM_ACCESS_TOKEN")
  const accountId = readRequiredSetting("INSTAGRAM_ACCOUNT_ID")

  return {
    name: "Instagram",
    ownAuthorId: readRequiredSetting("INSTAGRAM_USERNAME"),
    listRecentPosts: () => listRecentPosts(accountId, accessToken),
    listComments: async postId => {
      const comments = await listComments(postId, accessToken)

      return comments.map(comment => ({
        ...comment,
        authorId: comment.username,
      }))
    },
    hideComment: commentId => hideComment(commentId, accessToken),
  }
}
