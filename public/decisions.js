const STATUSES = ["HIDDEN", "WOULD_HIDE", "KEPT", "WOULD_KEEP"]
const STATUS_EXPLANATIONS = {
  WOULD_HIDE: "The comment breaks the rules, but the bot did not hide it: hiding was turned off (trial mode) or the comment was already hidden.",
  WOULD_KEEP: "The comment follows the rules, but it was already hidden when the bot checked it. The bot never unhides comments.",
}
const URL_SCHEME_PATTERN = /^https?:\/\/(www\.)?/
const FILTER_CAPTION_LENGTH = 50
const CUT_MARK = " [...]"

function createElement(tag, className, text) {
  const element = document.createElement(tag)

  if (className) {
    element.className = className
  }

  if (text !== undefined) {
    element.textContent = text
  }

  return element
}

// decisions.css shows the explanation when the element is hovered
function explainStatus(element, status) {
  if (status in STATUS_EXPLANATIONS) {
    element.setAttribute("aria-description", STATUS_EXPLANATIONS[status])
  }
}

function addSection(container, label, content) {
  container.append(createElement("h3", "", label))
  container.append(content)
}

function buildPostLink(postUrl) {
  const postLink = createElement("a", "inline-link", postUrl.replace(URL_SCHEME_PATTERN, ""))
  postLink.href = postUrl
  postLink.target = "_blank"
  postLink.rel = "noopener"

  return postLink
}

function describePostForFilter(postUrl, postCaption) {
  const shortUrl = postUrl.replace(URL_SCHEME_PATTERN, "")

  if (!postCaption) {
    return shortUrl
  }

  const captionCharacters = Array.from(postCaption.replace(/\s+/g, " ").trim())
  const captionStart = captionCharacters.slice(0, FILTER_CAPTION_LENGTH).join("")
  const isCut = captionCharacters.length > FILTER_CAPTION_LENGTH

  return (isCut ? captionStart + CUT_MARK : captionStart) + " (" + shortUrl + ")"
}

// Decisions saved before Facebook support have no platform
function getPlatform(decision) {
  return decision.platform ?? "Instagram"
}

function buildRulesElement(moderationRules) {
  // Decisions saved by older bot versions have no rules
  if (!moderationRules) {
    return createElement("p", "rules meta", "Rules preview is not available for this decision.")
  }

  const element = createElement("details", "rules")
  element.append(createElement("summary", "", "Click to expand rules"))
  addSection(element, "HIDE", createElement("p", "", moderationRules.hide))
  addSection(element, "KEEP", createElement("p", "", moderationRules.keep))

  return element
}

function buildDecisionElement(decision) {
  const element = createElement("details", "decision")
  const summary = createElement("summary")
  const details = createElement("div", "details")
  const badge = createElement("span", "badge", decision.status)
  element.dataset.status = decision.status
  explainStatus(badge, decision.status)

  summary.append(badge)
  summary.append(createElement("span", "platform", getPlatform(decision)))
  summary.append(createElement("span", "when", decision.decidedAtText))
  summary.append(createElement("span", "comment-start", decision.text))

  addSection(details, "Comment", createElement("p", "", decision.text))
  addSection(details, "Reason", createElement("p", "", decision.reason))
  details.append(buildRulesElement(decision.moderationRules))

  if (decision.note) {
    addSection(details, "Note", createElement("p", "note", decision.note))
  }

  if (decision.postCaption) {
    addSection(details, "Post text", createElement("p", "", decision.postCaption))
  }

  addSection(details, "Post", buildPostLink(decision.postUrl))
  addSection(details, "Comment ID", createElement("p", "meta", decision.commentId))

  element.append(summary, details)

  return element
}

function buildStatusFilter(status, count, activeStatuses, onChange) {
  const button = createElement("button", "status-filter active", status + " (" + count + ")")
  button.dataset.status = status
  explainStatus(button, status)

  button.addEventListener("click", () => {
    if (activeStatuses.has(status)) {
      activeStatuses.delete(status)
    } else {
      activeStatuses.add(status)
    }

    button.classList.toggle("active", activeStatuses.has(status))
    onChange()
  })

  return button
}

function fillPostFilter(select, decisions) {
  const captionsByPostUrl = new Map()

  for (const decision of decisions) {
    if (!captionsByPostUrl.get(decision.postUrl)) {
      captionsByPostUrl.set(decision.postUrl, decision.postCaption)
    }
  }

  const allPostsOption = createElement("option", "", "All posts (" + captionsByPostUrl.size + ")")
  allPostsOption.value = ""
  select.append(allPostsOption)

  for (const [postUrl, postCaption] of captionsByPostUrl) {
    const option = createElement("option", "", describePostForFilter(postUrl, postCaption))
    option.value = postUrl
    select.append(option)
  }
}

function matchesFilters(decision, activeStatuses, platform, postUrl, searchText) {
  const searchedText = [
    decision.text,
    decision.reason,
    decision.commentId,
    decision.moderationRules?.hide,
    decision.moderationRules?.keep,
  ].join(" ").toLowerCase()

  return activeStatuses.has(decision.status)
    && (platform === "" || getPlatform(decision) === platform)
    && (postUrl === "" || decision.postUrl === postUrl)
    && searchedText.includes(searchText)
}

function applyFilters(entries, activeStatuses) {
  const platform = document.getElementById("platform-filter").value
  const postUrl = document.getElementById("post-filter").value
  const searchText = document.getElementById("search").value.trim().toLowerCase()
  let visibleCount = 0

  for (const entry of entries) {
    const isVisible = matchesFilters(entry.decision, activeStatuses, platform, postUrl, searchText)
    entry.element.hidden = !isVisible
    visibleCount += isVisible ? 1 : 0
  }

  document.getElementById("no-matches").hidden = visibleCount > 0
}

function setAllOpen(entries, isOpen) {
  for (const entry of entries) {
    entry.element.open = isOpen
  }
}

function connectFilters(decisions, entries) {
  const activeStatuses = new Set(STATUSES)
  const onFilterChange = () => applyFilters(entries, activeStatuses)
  const statusFilters = document.getElementById("status-filters")

  for (const status of STATUSES) {
    const count = decisions.filter((decision) => decision.status === status).length
    statusFilters.append(buildStatusFilter(status, count, activeStatuses, onFilterChange))
  }

  fillPostFilter(document.getElementById("post-filter"), decisions)

  document.getElementById("platform-filter").addEventListener("change", onFilterChange)
  document.getElementById("post-filter").addEventListener("change", onFilterChange)
  document.getElementById("search").addEventListener("input", onFilterChange)
  document.getElementById("expand-all").addEventListener("click", () => setAllOpen(entries, true))
  document.getElementById("collapse-all").addEventListener("click", () => setAllOpen(entries, false))

  // The browser may restore earlier filter values after a refresh
  onFilterChange()
}

function showDecisions(decisions) {
  const decisionCount = document.getElementById("decision-count")

  if (decisions.length === 0) {
    decisionCount.textContent = "No decisions saved yet."
    return
  }

  decisions.sort((first, second) => second.decidedAt.localeCompare(first.decidedAt))
  decisionCount.textContent = decisions.length + " decisions, newest first"

  const entries = decisions.map((decision) => ({ decision, element: buildDecisionElement(decision) }))
  document.getElementById("decision-list").append(...entries.map((entry) => entry.element))

  connectFilters(decisions, entries)
  document.getElementById("decision-browser").hidden = false
}

// Uses fetchJson and formatKyivDate from index.js
async function loadDecisions() {
  const lastRun = document.getElementById("last-run")

  try {
    const { lastRunAt, decisions } = await fetchJson("/comment-decisions")
    lastRun.textContent = lastRunAt ? formatKyivDate(new Date(lastRunAt)) : "none yet"

    showDecisions(decisions)
  } catch (error) {
    console.error("Could not load the decisions:", error)
    lastRun.textContent = "unavailable"
    document.getElementById("decision-count").textContent = "Decisions could not be loaded."
  }
}

loadDecisions()
