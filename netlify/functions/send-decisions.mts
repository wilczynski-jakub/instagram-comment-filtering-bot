import type { Config } from "@netlify/functions"
import { loadDecisionLog } from "../../src/decision-store.mts"

export default async () => {
  const decisionLog = await loadDecisionLog()

  return Response.json(decisionLog, { headers: { "Cache-Control": "no-store" } })
}

export const config: Config = {
  path: "/comment-decisions",
}
