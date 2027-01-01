const TOKEN_SETTINGS: Record<string, string> = {
  Instagram: "INSTAGRAM_ACCESS_TOKEN",
  Facebook: "FACEBOOK_PAGE_ACCESS_TOKEN",
}

export interface ErrorExplanation {
  text: string
  todo: string | null
}

function isMissingSetting(message: string) {
  return message.endsWith(" is not set")
}

function isAccessRefused(message: string) {
  return message.includes(
    "access token is valid",
  )
}

function isNetworkProblem(message: string) {
  return /timed? ?out|abort|fetch failed|request failed/i
    .test(message)
}

function explainMissingSetting(
  platformName: string,
  message: string,
): ErrorExplanation {
  return {
    text: `${platformName} could not be ` +
      "checked: a setting is missing.",
    todo: `Add the setting "${message}" ` +
      "in Netlify, then deploy again.",
  }
}

function explainAccessRefused(
  platformName: string,
): ErrorExplanation {
  const setting = TOKEN_SETTINGS[platformName]

  return {
    text: `${platformName} could not be ` +
      "checked: it refused access. The " +
      "access token has most likely expired.",
    todo: "Create a new access token, put " +
      `it in the ${setting} setting in ` +
      "Netlify, then deploy again.",
  }
}

function explainNetworkProblem(
  platformName: string,
): ErrorExplanation {
  return {
    text: `${platformName} could not be ` +
      "reached. It is tried again in the " +
      "next run.",
    todo: null,
  }
}

function explainUnexpectedProblem(
  platformName: string,
): ErrorExplanation {
  return {
    text: `${platformName} could not be ` +
      "checked: something unexpected " +
      "went wrong.",
    todo: "If this keeps happening, show " +
      "the technical details to a developer.",
  }
}

export function explainPlatformError(
  platformName: string,
  error: unknown,
): ErrorExplanation {
  const message = error instanceof Error
    ? error.message
    : String(error)

  if (isMissingSetting(message)) {
    return explainMissingSetting(
      platformName,
      message,
    )
  }

  if (isAccessRefused(message)) {
    return explainAccessRefused(platformName)
  }

  if (isNetworkProblem(message)) {
    return explainNetworkProblem(platformName)
  }

  return explainUnexpectedProblem(platformName)
}
