import { writeFile } from "node:fs/promises"

const siteName = process.env.NETLIFY_SITE_NAME || process.env.SITE_NAME

const siteInfo = {
  zipCreatedAt: new Date().toISOString(),
  ...(siteName ? { siteName } : {}),
}

await writeFile(
  new URL("../public/site-info.json", import.meta.url),
  `${JSON.stringify(siteInfo, null, 2)}\n`,
)
