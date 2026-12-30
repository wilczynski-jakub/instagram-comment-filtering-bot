const zipCreated = document.getElementById("zip-created");
const latestCommit = document.getElementById("latest-commit");
const dateError = document.getElementById("date-error");
const dashboardLink = document.getElementById("netlify-dashboard");
const dashboardLoading = document.getElementById("dashboard-loading");
const blobsDashboard = document.getElementById("blobs-dashboard");
const blobsDashboardLoading = document.getElementById("blobs-dashboard-loading");
const GITHUB_COMMIT_URL = "https://api.github.com/repos/wilczynski-jakub/instagram-comment-filtering-bot/commits/main";

function displayDate(element, value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Site info contains an invalid date");
  }

  element.dateTime = date.toISOString();
  element.textContent = new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Kyiv",
  }).format(date);
}

async function loadSiteInfo() {
  try {
    const response = await fetch("/site-info.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Site info request failed (${response.status})`);
    }

    const siteInfo = await response.json();
    displayDate(zipCreated, siteInfo.zipCreatedAt);

    if (siteInfo.siteName) {
      dashboardLink.href = `https://app.netlify.com/sites/${encodeURIComponent(siteInfo.siteName)}/deploys`;
      dashboardLink.hidden = false;
      dashboardLoading.hidden = true;
      blobsDashboard.href = `https://app.netlify.com/sites/${encodeURIComponent(siteInfo.siteName)}/blobs`;
      blobsDashboard.hidden = false;
      blobsDashboardLoading.hidden = true;
    } else {
      dashboardLoading.textContent = "Link do panelu Netlify nie jest skonfigurowany.";
      blobsDashboardLoading.textContent = "panelu Blobs w Netlify (link nie jest skonfigurowany)";
    }
  } catch (error) {
    console.error("Could not load Netlify build info:", error);
    zipCreated.textContent = "Data niedostępna";
    dateError.hidden = false;
    dashboardLoading.textContent = "Link do panelu Netlify jest chwilowo niedostępny.";
    blobsDashboardLoading.textContent = "panelu Blobs w Netlify";
  }
}

async function loadLatestCommit() {
  try {
    const response = await fetch(GITHUB_COMMIT_URL, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(`GitHub API request failed (${response.status})`);
    }

    const commit = await response.json();
    displayDate(latestCommit, commit.commit.committer.date);
  } catch (error) {
    console.error("Could not load latest GitHub commit date:", error);
    latestCommit.textContent = "Data niedostępna";
  }
}

loadSiteInfo();
loadLatestCommit();
