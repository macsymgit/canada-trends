# Canada Top 10 Trends

A static page with the top 10 trending topics in Canada from Google and YouTube, updated every Monday.

- `scan.mjs` gets the data and writes `site/data/<date>.json`. It needs Node 22+ and has no dependencies.
- `site/index.html` is the page. It shows whatever lists are in the data file.
- `.github/workflows/weekly.yml` scans and publishes on Mondays at 12:00 UTC (7 AM Eastern, 8 AM in summer). If a scan fails, the previous list stays online.

The YouTube list takes the week's 24 biggest Google topics and ranks them by YouTube search interest. It is not YouTube's own trending list, so topics that are big only on YouTube are missing.

## Setup

1. Add a repository secret named `FIRECRAWL_API_KEY`: `gh secret set FIRECRAWL_API_KEY`
2. In Settings > Pages, set the source to "GitHub Actions".
3. To scan now: `gh workflow run weekly.yml`

One scan uses about 35 Firecrawl credits.

## Run locally

    node --test
    FIRECRAWL_API_KEY=... node scan.mjs
    npx serve site

## Add a site

Write a function in `scan.mjs` that returns `{ id, name, note, items }` and add it to `lists` in `scan()`. The page needs no changes. Planned, free sources first: Hacker News, GitHub, Reddit, Etsy, X.
