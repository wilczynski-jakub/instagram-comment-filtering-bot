import type { Config } from "@netlify/functions"
import { loadDecisionLog } from "../../src/decision-store.mts"
import { loadRunLog } from "../../src/run-log.mts"

export default async () => {
  const decisionLog = await loadDecisionLog()
  const { runs } = await loadRunLog()
  const body = { ...decisionLog, runs }

  return Response.json(body, { headers: { "Cache-Control": "no-store" } })
}

export const config: Config = {
  path: "/comment-decisions",
}
