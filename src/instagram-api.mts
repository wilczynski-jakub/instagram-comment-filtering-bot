const GRAPH_API_URL = "https://graph.facebook.com/v27.0"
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

async function callGraphApi(path: string, accessToken: string, method = "GET") {
  const response = await fetch(`${GRAPH_API_URL}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const body = await response.json()

  if (!response.ok) {
    throw new Error(`Graph API ${method} failed (${response.status}): ${body.error?.message}`)
  }

  return body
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
  await callGraphApi(`${commentId}?hide=true`, accessToken, "POST")
}
