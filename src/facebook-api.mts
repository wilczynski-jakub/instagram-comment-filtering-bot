import type { Comment, Platform, Post } from "./check-comments.mts"
import { callGraphApi } from "./graph-api.mts"

const COMMENTS_PER_PAGE_LIMIT = 50
const REQUEST_TIMEOUT_MS = 8000

interface FacebookPost {
  id: string
  permalink_url: string
  message?: string
}

interface FacebookComment {
  id: string
  message?: string
  from?: { id: string }
  is_hidden?: boolean
}

function callFacebookApi(path: string, accessToken: string, method = "GET") {
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)

  return callGraphApi(path, accessToken, { method, signal })
}

async function listRecentPosts(
  pageId: string,
  accessToken: string,
  maxPosts: number,
): Promise<Post[]> {
  const fields = "id,message,permalink_url"
  const page = await callFacebookApi(
    `${pageId}/published_posts` +
      `?fields=${fields}` +
      `&limit=${maxPosts}`,
    accessToken,
  )

  return page.data.map((post: FacebookPost) => ({
    id: post.id,
    permalink: post.permalink_url.replace(/\/$/, ""),
    caption: post.message ?? null,
  }))
}

// filter=stream returns comments and replies of all levels in one list
async function listAllComments(
  postId: string,
  accessToken: string,
  maxComments: number,
) {
  const path =
    `${postId}/comments?filter=stream&fields=id,message,from,is_hidden` +
    `&limit=${COMMENTS_PER_PAGE_LIMIT}`
  const comments: FacebookComment[] = []
  let cursorParameter = ""

  do {
    const page = await callFacebookApi(path + cursorParameter, accessToken)
    comments.push(...page.data)
    // The "next" link is not followed, because it may carry the access token
    cursorParameter = page.paging?.next
      ? `&after=${encodeURIComponent(page.paging.cursors.after)}`
      : ""
  } while (cursorParameter && comments.length < maxComments)

  return comments.slice(0, maxComments)
}

async function listComments(
  postId: string,
  accessToken: string,
  maxComments: number,
): Promise<Comment[]> {
  const comments: Comment[] = []

  for (const comment of await listAllComments(postId, accessToken, maxComments)) {
    // A comment with only a sticker or a photo has no text to judge
    if (comment.message) {
      comments.push({
        id: comment.id,
        text: comment.message,
        authorId: comment.from?.id,
        hidden: comment.is_hidden,
      })
    }
  }

  return comments
}

async function hideComment(commentId: string, accessToken: string) {
  await callFacebookApi(`${commentId}?is_hidden=true`, accessToken, "POST")
}

export function createFacebookPlatform(
  maxPosts: number,
  maxComments: number,
): Platform | null {
  const pageId = Netlify.env.get("FACEBOOK_PAGE_ID")
  const accessToken = Netlify.env.get("FACEBOOK_PAGE_ACCESS_TOKEN")

  if (!pageId || !accessToken) {
    return null
  }

  return {
    name: "Facebook",
    ownAuthorId: pageId,
    listRecentPosts: () => listRecentPosts(pageId, accessToken, maxPosts),
    listComments: postId => listComments(postId, accessToken, maxComments),
    hideComment: commentId => hideComment(commentId, accessToken),
  }
}
