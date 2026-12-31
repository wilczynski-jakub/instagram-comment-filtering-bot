import type { Config } from "@netlify/functions"
import { loadDecisionsPage } from "../../src/decision-store.mts"

const MISSING_PAGE = `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<title>Decyzje bota</title>
<style>
body {
  color-scheme: dark;
  margin: 0;
  padding: 24px;
  background: #10161d;
  color: #aab6c3;
  font: 15px/1.5 system-ui, sans-serif;
  text-align: center;
}
</style>
</head>
<body>
<p>Brak zapisanych decyzji bota.</p>
</body>
</html>
`

function buildPageResponse(page: string, status: number) {
  return new Response(page, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  })
}

export default async () => {
  const page = await loadDecisionsPage()

  return page === null ? buildPageResponse(MISSING_PAGE, 404) : buildPageResponse(page, 200)
}

export const config: Config = {
  path: "/comment-decisions",
}
