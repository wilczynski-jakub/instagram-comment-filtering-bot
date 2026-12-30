const GRAPH_API_URL = "https://graph.facebook.com/v27.0"
const ACCESS_ERROR_CODES = [10, 102, 190]
const ACCESS_ERROR_HINT = "check that the access token is valid and has the required permissions"

interface GraphApiError {
  message?: string
  code?: number
  error_subcode?: number
}

interface GraphApiRequest {
  method?: string
  signal?: AbortSignal
}

function describeError(error: GraphApiError | undefined) {
  const code = error?.code ?? 0
  const isAccessError = ACCESS_ERROR_CODES.includes(code) || (code >= 200 && code < 300)
  const description = `code ${code}, subcode ${error?.error_subcode ?? "none"}: ${error?.message}`

  return isAccessError ? `${description} (${ACCESS_ERROR_HINT})` : description
}

// The token goes only in the header, and is cut out of network errors, so it never reaches the logs
async function sendRequest(path: string, accessToken: string, { method, signal }: GraphApiRequest) {
  try {
    return await fetch(`${GRAPH_API_URL}/${path}`, {
      method,
      signal,
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  } catch (error) {
    throw new Error(`Graph API request failed: ${String(error).replaceAll(accessToken, "[token]")}`)
  }
}

export async function callGraphApi(path: string, accessToken: string, request: GraphApiRequest = {}) {
  const method = request.method ?? "GET"
  const response = await sendRequest(path, accessToken, { ...request, method })
  const body = await response.json()

  if (!response.ok) {
    throw new Error(`Graph API ${method} failed (${response.status}), ${describeError(body.error)}`)
  }

  return body
}
