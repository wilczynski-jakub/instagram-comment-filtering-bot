import { randomUUID } from "node:crypto"

const MAX_TEXT_LENGTH = 1000
const CUT_MARK = " [...]"
const TAG_ID_LENGTH = 12

// An emoji with its modifiers, joined
// emoji, or a pair of flag letters
const EMOJI_PATTERN =
  "\\p{Extended_Pictographic}" +
  "(?:\\p{Emoji_Modifier}|\\uFE0F)*" +
  "(?:\\u200D\\p{Extended_Pictographic}" +
  "(?:\\p{Emoji_Modifier}|\\uFE0F)*)*" +
  "|\\p{Regional_Indicator}{2}"

// Letters of every alphabet, digits,
// a space and a short list of marks
const ALLOWED_PATTERN =
  "[\\p{L}\\p{M}\\p{N} " +
  ".,!?:;'\"()@#$%&+=/*_~\\-]"

// Group 1 is kept as an emoji, group 2
// as an allowed character, rest is dropped
const TOKEN_PATTERN = new RegExp(
  `(${EMOJI_PATTERN})|(${ALLOWED_PATTERN})|[^]`,
  "gu",
)

// Every character that is not allowed,
// also a new line or a tab, becomes a
// space. Spaces in a row become one.
function keepAllowedCharacters(
  text: string,
) {
  return text
    .replace(
      TOKEN_PATTERN,
      (_match, emoji, allowed) =>
        emoji ?? allowed ?? " ",
    )
    .replace(/ +/g, " ")
    .trim()
}

function cutText(
  text: string,
  maxLength: number,
) {
  const characters = Array.from(text)

  if (characters.length <= maxLength) {
    return text
  }

  return characters
    .slice(0, maxLength)
    .join("") + CUT_MARK
}

// Makes untrusted text one short line of
// allowed characters, safe to put in a prompt
export function sanitizeUntrustedText(
  text: string,
) {
  const kept = keepAllowedCharacters(text)

  return cutText(kept, MAX_TEXT_LENGTH)
}

// A new random tag for every request, so
// the text cannot close it by guessing
export function wrapInRandomTag(
  name: string,
  text: string,
) {
  const id = randomUUID()
    .replaceAll("-", "")
    .slice(0, TAG_ID_LENGTH)
  const tag = `${name}-${id}`

  return `<${tag}>${text}</${tag}>`
}
