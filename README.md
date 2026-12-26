# Instagram Comment Filtering Bot

A Netlify scheduled function that checks new Instagram comments every 5 minutes and uses Claude to hide spam, following rules kept in a Google Doc.

## Setup

1. Deploy this repo to Netlify.
2. In the Netlify UI, set these environment variables:

| Variable | What it is |
| --- | --- |
| `ANTHROPIC_API_KEY` | Claude API key |
| `INSTAGRAM_ACCESS_TOKEN` | Instagram Graph API token |
| `INSTAGRAM_ACCOUNT_ID` | ID of the Instagram account to moderate |
| `INSTAGRAM_USERNAME` | Its username, so the bot skips your own comments |
| `RULES_DOCUMENT_URL` | Google Doc export link, e.g. `https://docs.google.com/document/d/<id>/export?format=txt` |
| `PROFILE_DESCRIPTION` | Optional: what the profile is about, e.g. `an Instagram profile about travel` |
| `HIDE_SPAM` | `true` hides spam; anything else only logs the verdicts (trial mode) |

## Rules document

The doc must be readable by anyone with the link and contain two headings: `UKRYWAJ` (what to hide) and `ZOSTAWIAJ` (what to keep). Make it view-only, since whoever edits it controls the bot.

Comment texts, usernames and verdicts are stored in Netlify Blobs.
