# Instagram Comment Filtering Bot

A Netlify scheduled function that checks new Instagram and Facebook Page comments every 5 minutes and uses Claude to hide spam, following rules kept in a Google Doc.

## Setup

1. Deploy this repo to Netlify.
2. In the Netlify UI, set these environment variables:

| Variable | What it is |
| --- | --- |
| `INSTAGRAM_ACCESS_TOKEN` | Instagram Graph API token |
| `INSTAGRAM_ACCOUNT_ID` | ID of the Instagram account to moderate |
| `INSTAGRAM_USERNAME` | Its username, so the bot skips your own comments |
| `FACEBOOK_PAGE_ID` | Optional: ID of the Facebook Page to moderate; without the two `FACEBOOK_` variables Facebook is skipped |
| `FACEBOOK_PAGE_ACCESS_TOKEN` | Optional: Page access token with `pages_show_list`, `pages_read_engagement`, `pages_read_user_content` and `pages_manage_engagement` |
| `RULES_DOCUMENT_URL` | Google Doc export link, e.g. `https://docs.google.com/document/d/<id>/export?format=txt` |
| `PROFILE_DESCRIPTION` | Optional: what the profile is about, e.g. `an Instagram profile about travel` |
| `HIDE_COMMENTS` | `true` hides comments that break the rules; anything else only logs the verdicts (trial mode) |

Claude is called through Netlify AI Gateway, so no Anthropic API key is needed.

## Public landing page

The `publish-zips` GitHub Actions workflow creates a `netlify-site.zip` asset on every push to `main`. The ZIP contains all tracked project files except `.github/`, including the Netlify configuration and scheduled bot functions, plus generated `site-info.json` with the ZIP creation time. Untracked and ignored local files, Git metadata and installed `node_modules` are excluded.

The ZIP is downloadable from the latest GitHub Release without a GitHub account. The optional `NETLIFY_SITE_NAME` Actions secret enables the Netlify dashboard link without putting the site name in source files. The full source remains available in the GitHub repository.

The landing page fetches the latest commit date directly from GitHub whenever it loads and shows a warning when that commit is newer than the deployed ZIP. Dates are in Kyiv time.

The page also shows the stored decisions, including the comments, through the `show-decisions-page` function at `/comment-decisions`. Before deploying, make the site private or password-protected in Netlify, and check that `/comment-decisions` is blocked too.

## Rules document

The doc must be readable by anyone with the link and contain two headings: `HIDE` (what to hide) and `KEEP` (what to keep). Make it view-only, since whoever edits it controls the bot.

The bot no longer stores a persistent backup of the rules. If the document cannot be fetched, that run fails instead of using stale rules. Any existing `last-working-rules` blob is no longer used and can be deleted from Netlify Blobs.

## Stored decisions

All decisions are kept in `COMMENTS_DECISIONS.html` in the Netlify Blobs store `comment-decisions`. The old `decisions.html` key is migrated automatically on the next run. The page header shows the last bot run. Each new decision entry includes the `HIDE` and `KEEP` rule sections used to classify it, but not the rest of the rules document. Older entries may not have these sections.

The landing page displays this report. The report has status filters, a platform filter (entries without a platform count as Instagram), a post filter, a search box and collapsible entries with the date (Kyiv time), the full comment, Claude's reason, the rules used, a note when nothing was changed, the post's text, the post link and the comment ID. The post filter shows the first 50 characters of each post's text with its link in brackets.

The statuses are `HIDDEN` (hidden), `KEPT` (not spam), `WOULD_HIDE` (spam left visible, because `HIDE_COMMENTS` is not `true` or the comment was already hidden) and `WOULD_KEEP` (not spam, the comment was already hidden). The bot never unhides a comment.

The page is built from [src/decisions-page.html](src/decisions-page.html), [src/decisions-page.css](src/decisions-page.css) and [src/decisions-page.js](src/decisions-page.js); the decisions themselves sit in the page as JSON, which the bot reads back on the next run.
