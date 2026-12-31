# Instagram Comment Filtering Bot

![Comment moderation bot: the results page](docs/comment-moderation-bot.png)

*The results page, translated into English.*

## What it does

The bot keeps a profile's comment section clean without anyone having to watch it.

1. Every 5 minutes it checks new comments on an Instagram account and, optionally, on a Facebook Page.
2. Claude judges each comment against rules written in plain sentences in a Google Doc.
3. It hides comments that break the rules: spam, scams, hate and insults aimed at Ukrainians, historical provocations, Russian propaganda and vulgar attacks.
4. It leaves calm questions, factual discussion, polite criticism and quoting offensive content in order to condemn it.
5. It has a trial mode in which nothing is hidden, and it never unhides a comment that was hidden.
6. A results page lists every decision with its reason and filters, and shows whether the ZIP used for updating the project is up to date.

Demo accounts: [Instagram](https://www.instagram.com/komentarze.demo.4827/) · [Facebook Page](https://www.facebook.com/61598477360674) · [hiding rules](https://docs.google.com/document/d/1gxoEIzIqbTLW644_1f6zm6Ahws4ScSyj-8Lihh3pbik/edit)

## Technical details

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

The ZIP is downloadable from the latest GitHub Release without a GitHub account. The Netlify dashboard link goes through the `redirect-to-netlify-deploys` function, which reads the site name from Netlify. The full source remains available in the GitHub repository.

The landing page fetches the latest commit date directly from GitHub whenever it loads and shows a warning when that commit is newer than the deployed ZIP. Dates are in Kyiv time.

The page also shows the stored decisions, including the comments, through the `send-decisions` function at `/comment-decisions`. Before deploying, make the site private or password-protected in Netlify, and check that `/comment-decisions` is blocked too.

## Rules document

The doc must be readable by anyone with the link and contain two headings: `HIDE` (what to hide) and `KEEP` (what to keep). Make it view-only, since whoever edits it controls the bot.

The bot no longer stores a persistent backup of the rules. If the document cannot be fetched, that run fails instead of using stale rules. Any existing `last-working-rules` blob is no longer used and can be deleted from Netlify Blobs.

## Stored decisions

All decisions and the time of the last bot run are kept in `COMMENTS_DECISIONS.json` in the Netlify Blobs store `comment-decisions`. Decisions from the older HTML reports (`COMMENTS_DECISIONS.html` or `decisions.html`) are copied to it on the next run; the HTML blob stays untouched as a backup. Each new decision entry includes the `HIDE` and `KEEP` rule sections used to classify it, but not the rest of the rules document. Older entries may not have these sections.

The landing page lists the decisions, with status filters, a platform filter (entries without a platform count as Instagram), a post filter, a search box and collapsible entries with the date (Kyiv time), the full comment, Claude's reason, the rules used, a note when nothing was changed, the post's text, the post link and the comment ID. The post filter shows the first 50 characters of each post's text with its link in brackets.

The statuses are `HIDDEN` (hidden), `KEPT` (not spam), `WOULD_HIDE` (spam left visible, because `HIDE_COMMENTS` is not `true` or the comment was already hidden) and `WOULD_KEEP` (not spam, the comment was already hidden). The bot never unhides a comment.

The list is built by [public/decisions.js](public/decisions.js) and [public/decisions.css](public/decisions.css).
