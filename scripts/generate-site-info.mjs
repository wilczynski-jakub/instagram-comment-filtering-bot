import { writeFile } from "node:fs/promises"

const siteInfo = {
  zipCreatedAt: new Date().toISOString(),
}

await writeFile(
  new URL("../public/site-info.json", import.meta.url),
  `${JSON.stringify(siteInfo, null, 2)}\n`,
)
