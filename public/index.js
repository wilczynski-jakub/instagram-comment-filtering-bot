const COMMIT_URL = "https://api.github.com/repos/wilczynski-jakub/instagram-comment-filtering-bot/commits/main"
const COMMITS_URL =
  "https://api.github.com/repos/" +
  "wilczynski-jakub/" +
  "instagram-comment-filtering-bot/" +
  "commits"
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

// Only the first line of the message
function buildChangeItem(commit) {
  const item = document.createElement("li")
  const time = document.createElement("time")
  const title = document.createElement("span")
  const date = new Date(
    commit.commit.committer.date,
  )
  const message = commit.commit.message

  time.textContent = formatKyivDate(date)
  time.dateTime = date.toISOString()
  title.textContent = message.split("\n")[0]
  item.append(time, title)

  return item
}

function showChanges(commits) {
  const list = document.getElementById("changes-list")
  const count = document.getElementById("changes-count")

  list.replaceChildren(
    ...commits.map(buildChangeItem),
  )
  count.textContent = commits.length

  document.getElementById("changes").hidden =
    commits.length === 0
}

// Commits made after the ZIP was created
async function loadChanges() {
  try {
    const since = new Date(zipDate.dateTime)
    const commits = await fetchJson(
      `${COMMITS_URL}?per_page=100` +
        `&since=${since.toISOString()}`,
    )

    showChanges(commits)
  } catch (error) {
    console.error("Could not load changes:", error)
  }
}

// The status stays hidden until both dates are loaded
function showDatesStatus() {
  if (!zipDate.dateTime || !commitDate.dateTime) {
    return
  }

  const isOutdated = new Date(commitDate.dateTime) > new Date(zipDate.dateTime)

  document.getElementById("dates").classList.toggle("outdated", isOutdated)
  document.getElementById("dates-status").hidden = false

  // Open when the ZIP is outdated, folded when it is up to date
  document.getElementById("update-card").open = isOutdated

  if (isOutdated) {
    loadChanges()
  }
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

async function loadSiteInfo() {
  try {
    const siteInfo = await fetchJson("/site-info.json")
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
