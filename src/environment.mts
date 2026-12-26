export function readRequiredSetting(name: string) {
  const value = Netlify.env.get(name)

  if (!value) {
    throw new Error(`${name} is not set`)
  }

  return value
}
