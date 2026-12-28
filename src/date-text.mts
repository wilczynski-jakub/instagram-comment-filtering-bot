const MONTH_PREFIXES = [
  ["sty", "jan", "січ"],
  ["lut", "feb", "лют"],
  ["mar", "mar", "бер"],
  ["kwi", "apr", "кві"],
  ["maj", "may", "тра"],
  ["cze", "jun", "чер"],
  ["lip", "jul", "лип"],
  ["sie", "aug", "сер"],
  ["wrz", "sep", "вер"],
  ["paź", "oct", "жов"],
  ["lis", "nov", "лис"],
  ["gru", "dec", "гру"],
]
const ZONE_OFFSET_HOURS: Record<string, number> = { UTC: 0, CET: 1, CEST: 2, EET: 2, EEST: 3 }
const ZONES = "UTC|CEST|CET|EEST|EET"
const DAY_FIRST_PATTERN = new RegExp(
  `(?<day>\\d{1,2})\\s+(?<month>\\p{L}+)\\.?\\s+(?<year>\\d{4}),?\\s+(?<hour>\\d{1,2}):(?<minute>\\d{2})\\s+(?<zone>${ZONES})`,
  "iu",
)
const MONTH_FIRST_PATTERN = new RegExp(
  `(?<month>\\p{L}+)\\.?\\s+(?<day>\\d{1,2}),?\\s+(?<year>\\d{4}),?\\s+(?<hour>\\d{1,2}):(?<minute>\\d{2})\\s+(?<zone>${ZONES})`,
  "iu",
)
const KYIV_TIME_ZONE = "Europe/Kyiv"
const KYIV_SUMMER_OFFSET = "GMT+3"

function findMonthIndex(monthText: string) {
  const prefix = monthText.toLowerCase().slice(0, 3)

  return MONTH_PREFIXES.findIndex(names => names.includes(prefix))
}

export function parseDateText(text: string) {
  const parts = (text.match(DAY_FIRST_PATTERN) ?? text.match(MONTH_FIRST_PATTERN))?.groups

  if (!parts) {
    return null
  }

  const monthIndex = findMonthIndex(parts.month)

  if (monthIndex === -1) {
    return null
  }

  const offsetHours = ZONE_OFFSET_HOURS[parts.zone.toUpperCase()]

  return new Date(Date.UTC(
    Number(parts.year),
    monthIndex,
    Number(parts.day),
    Number(parts.hour) - offsetHours,
    Number(parts.minute),
  ))
}

export function formatKyivDateText(date: Date) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: KYIV_TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "shortOffset",
  })
  const parts: Record<string, string> = {}

  for (const part of formatter.formatToParts(date)) {
    parts[part.type] = part.value
  }

  const polishMonth = MONTH_PREFIXES[Number(parts.month) - 1][0]
  const zone = parts.timeZoneName === KYIV_SUMMER_OFFSET ? "EEST" : "EET"

  return `${Number(parts.day)} ${polishMonth} ${parts.year} ${parts.hour}:${parts.minute} ${zone}`
}
