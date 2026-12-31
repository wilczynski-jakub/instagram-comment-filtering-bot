const COMMIT_URL = "https://api.github.com/repos/wilczynski-jakub/instagram-comment-filtering-bot/commits/main"
const KYIV_SUMMER_OFFSET = "GMT+3"
const zipDate = document.getElementById("zip-date")
const commitDate = document.getElementById("commit-date")

function formatKyivDate(date) {
  const formatter = new Intl.DateTimeFormat("pl-PL", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "shortOffset",
  })
  const parts = {}

  for (const part of formatter.formatToParts(date)) {
    parts[part.type] = part.value
  }

  const zone = parts.timeZoneName === KYIV_SUMMER_OFFSET ? "EEST" : "EET"

  return `${parts.day} ${parts.month} ${parts.year} · ${parts.hour}:${parts.minute} ${zone}`
}

// The status stays hidden until both dates are loaded
function showDatesStatus() {
  if (!zipDate.dateTime || !commitDate.dateTime) {
    return
  }

  const isOutdated = new Date(commitDate.dateTime) > new Date(zipDate.dateTime)

  document.getElementById("dates").classList.toggle("outdated", isOutdated)
  document.getElementById("dates-status").hidden = false
}

function displayDate(element, value) {
  const date = new Date(value)

  element.textContent = formatKyivDate(date)
  element.dateTime = date.toISOString()

  showDatesStatus()
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: "no-store" })

  if (!response.ok) {
    throw new Error(`Request for ${url} failed (${response.status})`)
  }

  return response.json()
}

function linkNetlifyDashboard(siteName) {
  const dashboardUrl = `https://app.netlify.com/sites/${encodeURIComponent(siteName)}/deploys`
  document.getElementById("netlify-dashboard").href = dashboardUrl
}

async function loadSiteInfo() {
  try {
    const siteInfo = await fetchJson("/site-info.json")

    if (siteInfo.siteName) {
      linkNetlifyDashboard(siteInfo.siteName)
    }

    displayDate(zipDate, siteInfo.zipCreatedAt)
  } catch (error) {
    console.error("Could not load site info:", error)
    zipDate.textContent = "Data niedostępna"
  }
}

async function loadLatestCommit() {
  try {
    const latestCommit = await fetchJson(COMMIT_URL)
    displayDate(commitDate, latestCommit.commit.committer.date)
  } catch (error) {
    console.error("Could not load the latest commit date:", error)
    commitDate.textContent = "Data niedostępna"
  }
}

loadSiteInfo()
loadLatestCommit()
