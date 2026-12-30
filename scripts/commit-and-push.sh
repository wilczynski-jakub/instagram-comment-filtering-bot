#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

exec >"$ROOT_DIR/output" 2>"$ROOT_DIR/stderr"
trap 'status=$?; printf "Command failed with exit code %s: %s\n" "$status" "$BASH_COMMAND" >&2' ERR

run() {
  printf "\n>>>"
  printf " %q" "$@"
  printf "\n"
  "$@"
}

paths=(
  .gitignore
  .github/workflows/publish-zips.yml
  README.md
  netlify/functions/check-new-comments.mts
  public/index.css
  public/index.html
  public/index.js
  public/images/download.svg
  public/images/download-zip.svg
  public/images/external-link.svg
  public/images/moderation.svg
  scripts/generate-site-info.mjs
  scripts/commit-and-push.sh
  src/check-comments.mts
  src/classify-with-claude.mts
  src/decision-store.mts
  src/decisions-page.css
  src/decisions-page.html
  src/decisions-page.js
  src/decisions-page.mts
  src/read-moderation-rules.mts
)

printf "Starting commit and git push.\n"
run git add -- "${paths[@]}"
if ! git diff --cached --quiet -- "${paths[@]}"; then
  run git commit --only \
    -m "Update landing page and decision report" \
    -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>" \
    -- "${paths[@]}"
else
  printf "No changes to commit in the project files.\n"
fi
run git push
printf "\nCommit and git push completed successfully.\n"
