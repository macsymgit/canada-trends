# Canada Top 10 Trends

A static page with the top 10 trending topics in Canada from Google, YouTube, Reddit (r/canada), X and Wikipedia, plus the week's top 10 on Hacker News, GitHub and Product Hunt (worldwide), updated every Monday.

- `scan.mjs` gets the data and writes `site/data/<date>.json`. It needs Node 22+ and has no dependencies.
- `videos.mjs` gets YouTube's most popular videos in Canada at every publish. YouTube does not allow keeping this data over 30 days, so it is not committed or archived.
- `site/index.html` is the page. It shows whatever lists are in the data file.
- `.github/workflows/weekly.yml` scans and publishes on Mondays at 12:00 UTC (7 AM Eastern, 8 AM in summer). If one site fails, the page says so and shows the rest. If the whole scan fails, the previous lists stay online.

The YouTube list takes the week's 24 biggest Google topics and ranks them by YouTube search interest. It is not YouTube's own trending list, so topics that are big only on YouTube are missing.

## Setup

1. Add a repository secret named `FIRECRAWL_API_KEY`: `gh secret set FIRECRAWL_API_KEY`
2. In Settings > Pages, set the source to "GitHub Actions".
3. To scan now: `gh workflow run weekly.yml`

One scan uses about 36 Firecrawl credits. Reddit closed its free feeds, so that list comes from a third-party provider through Firecrawl (1 credit). X, Wikipedia, Hacker News and GitHub are free and need no key. X's own trends API is paid, so that list comes from one page on [getdaytrends.com](https://getdaytrends.com/canada/top/longest/week/), which allows copying trend information but not mass extraction. Keep the credit on the page.

For the YouTube videos list, add a secret named `YOUTUBE_API_KEY` (a Google API key with YouTube Data API v3 enabled, free). Without it, the page leaves that list out.

For the Product Hunt list, add a secret named `PRODUCTHUNT_TOKEN` (the developer token of an app made at https://www.producthunt.com/v2/oauth/applications, free). Without it, the page leaves that list out. Their API is for non-commercial use only and asks for a link back.

To use another Firecrawl server, also add a secret named `FIRECRAWL_API_URL`, such as `https://firecrawl.example.com`. GitHub must be able to reach it. The key is then optional. The Google and YouTube lists need Firecrawl's trends data, which [self-hosted servers do not include](https://docs.firecrawl.dev/contributing/self-host).

## Run locally

    node --test
    FIRECRAWL_API_KEY=... node scan.mjs
    npx serve site

## Add a site

Write a function in `scan.mjs` that returns `{ note, linkText, items }` and add it to `sites` in `scan()`. The page needs no changes. Etsy was checked in January 2027 and left out: it has no public trending list, and the free trackers (RankHero, Podezzy, eMarketInsight) forbid scraping.
