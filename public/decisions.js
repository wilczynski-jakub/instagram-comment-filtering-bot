const STATUSES = ["HIDDEN", "WOULD_HIDE", "KEPT", "WOULD_KEEP"]
const STATUS_EXPLANATIONS = {
  WOULD_HIDE: "The comment breaks the rules, but the bot did not hide it: hiding was turned off (trial mode) or the comment was already hidden.",
  WOULD_KEEP: "The comment follows the rules, but it was already hidden when the bot checked it. The bot never unhides comments.",
}
const BOT_SILENCE_WARNING_MINUTES = 15
const URL_SCHEME_PATTERN = /^https?:\/\/(www\.)?/
const FILTER_CAPTION_LENGTH = 50
const CUT_MARK = " [...]"
const POST_TITLE_LENGTH = 40

// Older decisions get the date in a
// later run of the bot
const PENDING_DATE_TEXT =
  "Date pending (asked in a " +
  "later run)"

// The API said the comment is gone,
// so the date is not asked for again
const MISSING_DATE_TEXT =
  "Date unavailable (comment " +
  "probably deleted)"

const UNKNOWN_AUTHOR_TEXT =
  "Unknown author"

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

function shortenText(text, maxLength) {
  const characters = Array.from(
    text.replace(/\s+/g, " ").trim(),
  )

  if (characters.length <= maxLength) {
    return characters.join("")
  }

  return characters
    .slice(0, maxLength)
    .join("") + CUT_MARK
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
  element.append(createElement("summary", "", "Rules used for this decision"))
  addSection(element, "HIDE", createElement("p", "", moderationRules.hide))
  addSection(element, "KEEP", createElement("p", "", moderationRules.keep))

  // Only decisions saved by newer bot versions have it
  if (moderationRules.reset) {
    addSection(element, "RESET", createElement("p", "", moderationRules.reset))
  }

  return element
}

// No field at all: not asked for yet.
// null: asked, and the comment is gone.
function describeMissingDate(decision) {
  const wasChecked =
    decision.commentCreatedAtText
      !== undefined

  return wasChecked
    ? MISSING_DATE_TEXT
    : PENDING_DATE_TEXT
}

// Older decisions may not have the date
// or author yet, or the comment is gone
function buildOptionalText(
  className,
  text,
  fallback,
) {
  const fullClassName = text
    ? className
    : className + " unknown"

  return createElement(
    "span",
    fullClassName,
    text ?? fallback,
  )
}

function buildDecisionElement(decision) {
  const element = createElement("details", "decision")
  const summary = createElement("summary")
  const details = createElement("div", "details")
  const badge = createElement("span", "badge", decision.status)
  element.dataset.status = decision.status
  explainStatus(badge, decision.status)

  const when = buildOptionalText(
    "when",
    decision.commentCreatedAtText,
    describeMissingDate(decision),
  )

  const author = buildOptionalText(
    "author",
    decision.author,
    UNKNOWN_AUTHOR_TEXT,
  )

  summary.append(badge)
  summary.append(createElement("span", "platform", getPlatform(decision)))
  summary.append(when)
  summary.append(createElement("span", "comment-start", decision.text))
  summary.append(author)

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

function buildPostHead(post) {
  const head = createElement("div", "post-head")
  const caption = post.postCaption
    ? shortenText(
      post.postCaption,
      POST_TITLE_LENGTH,
    )
    : "(no text)"

  const title = createElement(
    "span",
    "post-title",
    caption,
  )
  const count = createElement(
    "span",
    "post-count",
    post.newComments + " new",
  )

  title.title = post.postCaption ?? ""
  head.append(
    createElement(
      "span",
      "post-platform",
      post.platform,
    ),
    title,
    buildPostLink(post.postUrl),
  )

  head.append(
    count,
    createElement(
      "span",
      "post-result",
      post.result,
    ),
  )

  return head
}

function buildPostGroup(post, entries) {
  const element = createElement(
    "div",
    "post-group",
  )
  const decisionElements = entries.map(
    (entry) => entry.element,
  )

  element.append(buildPostHead(post))
  element.append(...decisionElements)

  return element
}

function buildEmptyPosts(groups) {
  const element = createElement(
    "details",
    "empty-posts",
  )
  const noun = groups.length === 1
    ? "post"
    : "posts"
  const label = groups.length + " " + noun
    + " with no new comments found"

  element.append(
    createElement("summary", "", label),
  )
  element.append(...groups)

  return element
}

function buildPostGroups(run, entries) {
  const posts = run?.posts ?? []
  const unassigned = new Set(entries)
  const emptyGroups = []
  const filledGroups = []

  for (const post of posts) {
    const postEntries = entries.filter(
      (entry) =>
        entry.decision.postUrl
          === post.postUrl,
    )

    for (const entry of postEntries) {
      unassigned.delete(entry)
    }

    const isEmpty = postEntries.length === 0
    const target = isEmpty
      ? emptyGroups
      : filledGroups

    target.push(
      buildPostGroup(post, postEntries),
    )
  }

  const looseElements = [...unassigned].map(
    (entry) => entry.element,
  )

  if (emptyGroups.length === 0) {
    return [
      ...filledGroups,
      ...looseElements,
    ]
  }

  return [
    buildEmptyPosts(emptyGroups),
    ...filledGroups,
    ...looseElements,
  ]
}

function buildEventLine(event) {
  const line = createElement("div", "log-line")
  const labels = { info: "Info", warn: "Problem" }

  line.append(createElement("span", "t", event.time))
  line.append(createElement("span", "lvl " + event.level, labels[event.level]))
  line.append(createElement("span", "msg", event.text))

  return line
}

function buildProblemBox(run) {
  const box = createElement("div", "problem-box")

  if (run.todo) {
    addSection(box, "What to do", createElement("p", "todo", run.todo))
  }

  if (run.events.length > 0) {
    box.append(createElement("h3", "", "Log of this run"))
    box.append(...run.events.map(buildEventLine))
  }

  if (run.technicalDetails) {
    const technical = createElement("details")
    technical.append(createElement("summary", "", "Technical details (for a developer)"))
    technical.append(createElement("pre", "", run.technicalDetails))
    box.append(technical)
  }

  return box
}

// Uses formatKyivDate from index.js
// Older runs have no duration saved
function formatRunDuration(durationMs) {
  if (typeof durationMs !== "number") {
    return null
  }

  const seconds = durationMs / 1000

  return `took ${seconds.toFixed(1)} s`
}

function buildRunHead(run) {
  const head = createElement("div", "run-head")

  if (run === null) {
    head.append(createElement("span", "run-summary", "Earlier decisions, saved before the run log existed"))

    return head
  }

  const isProblem = run.status === "PROBLEM"

  head.append(createElement("span", "run-time", formatKyivDate(new Date(run.startedAt))))
  head.append(createElement("span", "run-badge " + (isProblem ? "problem" : "ok"), run.status))
  head.append(createElement("span", "run-summary", run.summary))

  const duration = formatRunDuration(
    run.durationMs,
  )

  if (duration !== null) {
    head.append(createElement(
      "span",
      "run-duration",
      duration,
    ))
  }

  return head
}

// run is null for decisions that belong to no run
function buildRunElement(run, decisionEntries) {
  const isProblem = run?.status === "PROBLEM"
  const element = createElement("div", "run" + (isProblem ? " has-problem" : ""))

  element.append(buildRunHead(run))

  if (isProblem) {
    element.append(buildProblemBox(run))
  }

  element.append(
    ...buildPostGroups(run, decisionEntries),
  )

  return element
}

// Runs come newest first. Decisions that belong
// to no run go into one last group.
function groupEntriesByRun(entries, runs) {
  const unassigned = new Set(entries)
  const groups = []

  for (const run of runs) {
    const runEntries = entries.filter((entry) => unassigned.has(entry) && run.commentIds.includes(entry.decision.commentId))

    for (const entry of runEntries) {
      unassigned.delete(entry)
    }

    groups.push({ run, entries: runEntries })
  }

  if (unassigned.size > 0) {
    groups.push({ run: null, entries: [...unassigned] })
  }

  for (const group of groups) {
    group.element = buildRunElement(group.run, group.entries)
  }

  return groups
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

function isRunVisible(
  group,
  visibleEntryCount,
  runFilter,
  isFiltering,
) {
  const isProblem =
    group.run?.status === "PROBLEM"
  const hasEntries = group.entries.length > 0

  if (runFilter === "problems") {
    return isProblem
  }

  if (runFilter === "onlycomments"
    && !hasEntries) {
    return false
  }

  if (runFilter === "comments"
    && !hasEntries
    && !isProblem) {
    return false
  }

  if (isProblem) {
    return true
  }

  return hasEntries
    ? visibleEntryCount > 0
    : !isFiltering
}

function updatePostGroups(
  runElement,
  isFiltering,
) {
  const postGroups =
    runElement.querySelectorAll(
      ".post-group",
    )

  for (const postGroup of postGroups) {
    const visibleDecision =
      postGroup.querySelector(
        ".decision:not([hidden])",
      )

    postGroup.hidden =
      isFiltering && !visibleDecision
  }

  const emptySections =
    runElement.querySelectorAll(
      ".empty-posts",
    )

  for (const section of emptySections) {
    section.hidden = isFiltering
  }
}

function applyFilters(groups, activeStatuses) {
  const runFilter =
    document.getElementById("run-filter").value
  const platform = document.getElementById("platform-filter").value
  const postUrl = document.getElementById("post-filter").value
  const searchText = document.getElementById("search").value.trim().toLowerCase()
  const isFiltering =
    activeStatuses.size < STATUSES.length
    || platform !== ""
    || postUrl !== ""
    || searchText !== ""
  let visibleCount = 0

  for (const group of groups) {
    let visibleEntryCount = 0

    for (const entry of group.entries) {
      const isVisible = matchesFilters(entry.decision, activeStatuses, platform, postUrl, searchText)
      entry.element.hidden = !isVisible
      visibleEntryCount += isVisible ? 1 : 0
    }

    updatePostGroups(
      group.element,
      isFiltering,
    )

    const isGroupVisible = isRunVisible(
      group,
      visibleEntryCount,
      runFilter,
      isFiltering,
    )

    group.element.hidden = !isGroupVisible
    visibleCount += isGroupVisible ? 1 : 0
  }

  document.getElementById("no-matches").hidden = visibleCount > 0
}

function setAllOpen(entries, isOpen) {
  for (const entry of entries) {
    entry.element.open = isOpen
  }
}

function connectFilters(decisions, groups) {
  const entries = groups.flatMap(
    (group) => group.entries,
  )
  const activeStatuses = new Set(STATUSES)
  const onFilterChange = () =>
    applyFilters(groups, activeStatuses)
  const statusFilters = document.getElementById("status-filters")

  for (const status of STATUSES) {
    const count = decisions.filter((decision) => decision.status === status).length
    statusFilters.append(buildStatusFilter(status, count, activeStatuses, onFilterChange))
  }

  fillPostFilter(document.getElementById("post-filter"), decisions)

  document.getElementById("platform-filter").addEventListener("change", onFilterChange)
  document.getElementById("post-filter").addEventListener("change", onFilterChange)
  document.getElementById("search").addEventListener("input", onFilterChange)
  document.getElementById("run-filter").addEventListener("change", onFilterChange)
  document.getElementById("expand-all").addEventListener("click", () => setAllOpen(entries, true))
  document.getElementById("collapse-all").addEventListener("click", () => setAllOpen(entries, false))

  // The browser may restore earlier filter values after a refresh
  onFilterChange()
}

function showDecisions(decisions, runs) {
  const decisionCount = document.getElementById("decision-count")

  if (decisions.length === 0 && runs.length === 0) {
    decisionCount.textContent = "No decisions saved yet."
    return
  }

  decisions.sort((first, second) => second.decidedAt.localeCompare(first.decidedAt))
  decisionCount.textContent =
    decisions.length + " decisions in "
    + runs.length + " runs, newest first"

  const entries = decisions.map((decision) => ({ decision, element: buildDecisionElement(decision) }))
  const groups = groupEntriesByRun(entries, runs)

  document.getElementById("decision-list")
    .append(...groups.map((group) => group.element))

  connectFilters(decisions, groups)
  document.getElementById("decision-browser").hidden = false
}

function describeRunWarning(runs, lastRunAt) {
  const minutes = lastRunAt
    ? (Date.now() - new Date(lastRunAt)) / 60000
    : Infinity

  if (minutes > BOT_SILENCE_WARNING_MINUTES) {
    return "The bot has not run for "
      + Math.round(minutes)
      + " minutes. It should run every "
      + "5 minutes. Check that the site is "
      + "deployed and the schedule is active."
  }

  if (runs[0]?.status === "PROBLEM") {
    return "The latest run had a problem. "
      + "See its details below."
  }

  return null
}

function showRunWarning(runs, lastRunAt) {
  const warning =
    document.getElementById("run-warning")
  const text = describeRunWarning(
    runs,
    lastRunAt,
  )

  warning.textContent = text ?? ""
  warning.hidden = text === null
}

// Uses fetchJson and formatKyivDate from index.js
async function loadDecisions() {
  const lastRun = document.getElementById("last-run")

  try {
    const body = await fetchJson("/comment-decisions")
    const { lastRunAt, decisions } = body
    const runs = body.runs ?? []
    lastRun.textContent = lastRunAt ? formatKyivDate(new Date(lastRunAt)) : "none yet"

    showDecisions(decisions, runs)
    showRunWarning(runs, lastRunAt)
  } catch (error) {
    console.error("Could not load the decisions:", error)
    lastRun.textContent = "unavailable"
    document.getElementById("decision-count").textContent = "Decisions could not be loaded."
  }
}

loadDecisions()
