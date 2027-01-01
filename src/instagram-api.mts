import { readRequiredSetting } from "./environment.mts"

import type {
  CommentDetails,
  Platform,
} from "./check-comments.mts"

import {
  callGraphApi,
  nullIfMissing,
} from "./graph-api.mts"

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

export async function listRecentPosts(
  accountId: string,
  accessToken: string,
  maxPosts: number,
): Promise<InstagramPost[]> {
  const page = await callGraphApi(
    `${accountId}/media?fields=id,` +
      `permalink,caption` +
      `&limit=${maxPosts}`,
    accessToken,
  )

  return page.data.map((post: InstagramPost) => ({
    id: post.id,
    permalink: post.permalink.replace(/\/$/, ""),
    caption: post.caption ?? null,
  }))
}

export async function listComments(
  postId: string,
  accessToken: string,
  maxComments: number,
): Promise<InstagramComment[]> {
  const commentFields = "id,text,username,timestamp,hidden"
  const fields = `${commentFields},replies{${commentFields}}`
  const page = await callGraphApi(
    `${postId}/comments?fields=` +
      `${encodeURIComponent(fields)}` +
      `&limit=${maxComments}`,
    accessToken,
  )
  const all = page.data.flatMap(
    (comment: InstagramComment) => [
      comment,
      ...(comment.replies?.data ?? []),
    ],
  )

  // Comments and replies count together
  return all.slice(0, maxComments)
}

export async function hideComment(commentId: string, accessToken: string) {
  await callGraphApi(`${commentId}?hide=true`, accessToken, { method: "POST" })
}

export async function readCommentDetails(
  commentId: string,
  accessToken: string,
): Promise<CommentDetails | null> {
  const reading = callGraphApi(
    `${commentId}` +
      "?fields=timestamp,username",
    accessToken,
  )

  return reading.then(
    (comment: InstagramComment) => ({
      createdAt:
        new Date(comment.timestamp),
      author: comment.username ?? null,
    }),
    nullIfMissing,
  )
}

export function createInstagramPlatform(
  maxPosts: number,
  maxComments: number,
): Platform {
  const accessToken = readRequiredSetting("INSTAGRAM_ACCESS_TOKEN")
  const accountId = readRequiredSetting("INSTAGRAM_ACCOUNT_ID")

  return {
    name: "Instagram",
    ownAuthorId: readRequiredSetting("INSTAGRAM_USERNAME"),
    listRecentPosts: () =>
      listRecentPosts(
        accountId,
        accessToken,
        maxPosts,
      ),
    listComments: async postId => {
      const comments = await listComments(
        postId,
        accessToken,
        maxComments,
      )

      return comments.map(comment => ({
        ...comment,
        authorId: comment.username,
        authorName: comment.username,
        createdAt: comment.timestamp,
      }))
    },
    hideComment: commentId => hideComment(commentId, accessToken),
    readCommentDetails: commentId =>
      readCommentDetails(
        commentId,
        accessToken,
      ),
  }
}
