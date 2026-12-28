# Instagram Comment Filtering Bot

A Netlify scheduled function that checks new Instagram comments every 5 minutes and uses Claude to hide spam, following rules kept in a Google Doc.

## Setup

1. Deploy this repo to Netlify.
2. In the Netlify UI, set these environment variables:

| Variable | What it is |
| --- | --- |
| `INSTAGRAM_ACCESS_TOKEN` | Instagram Graph API token |
| `INSTAGRAM_ACCOUNT_ID` | ID of the Instagram account to moderate |
| `INSTAGRAM_USERNAME` | Its username, so the bot skips your own comments |
| `RULES_DOCUMENT_URL` | Google Doc export link, e.g. `https://docs.google.com/document/d/<id>/export?format=txt` |
| `PROFILE_DESCRIPTION` | Optional: what the profile is about, e.g. `an Instagram profile about travel` |
| `HIDE_COMMENTS` | `true` hides comments that break the rules; anything else only logs the verdicts (trial mode) |

Claude is called through Netlify AI Gateway, so no Anthropic API key is needed.

## Rules document

The doc must be readable by anyone with the link and contain two headings: `HIDE` (what to hide) and `KEEP` (what to keep). Make it view-only, since whoever edits it controls the bot.

## Stored decisions

Each checked comment gets one blob in the Netlify Blobs store `comment-decisions`. The blob's name is `<post link> - <status>: "<first 40 characters of the comment>" - <comment ID>`, where the status is `HIDDEN` (hidden), `TO_HIDE` (spam left visible because `HIDE_COMMENTS` is not `true`) or `KEPT` (not spam). Quotes in the comment are escaped as `\"`. The blob's content is Claude's reason for the decision, as plain text.
