import type { DecisionLog } from "./decision-store.mts"

const DATA_PATTERN = /<script type="application\/json" id="decisions-data">([\s\S]*?)<\/script>/
const LAST_RUN_PATTERN = /Last bot run: <time datetime="([^"]+)">/

// Reads the HTML reports in which the bot kept its decisions before it switched to JSON
export function readDecisionLogFromHtml(page: string): DecisionLog {
  const dataMatch = page.match(DATA_PATTERN)
  const lastRunMatch = page.match(LAST_RUN_PATTERN)

  return {
    lastRunAt: lastRunMatch ? lastRunMatch[1] : null,
    decisions: dataMatch ? JSON.parse(dataMatch[1]) : [],
  }
}
