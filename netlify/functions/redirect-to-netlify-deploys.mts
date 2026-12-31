import type { Config, Context } from "@netlify/functions"

export default (_request: Request, context: Context) => {
  const siteName = encodeURIComponent(context.site.name ?? "")

  return Response.redirect(`https://app.netlify.com/sites/${siteName}/deploys`)
}

export const config: Config = {
  path: "/netlify-deploys",
}
