# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Static page of weekly top 10 trends for Canada, live at https://macsymgit.github.io/canada-trends/. Plain Node 22+ ES modules and one HTML file: no dependencies, no `package.json`, no linter. The only build step is `prerender.mjs`, which runs at publish.

## Commands

    node --test                                        # all tests, no network or keys needed
    node --test --test-name-pattern="merges repeats"   # one test
    FIRECRAWL_API_KEY=... node scan.mjs                # real scan: spends about 36 Firecrawl credits, writes site/data/
    YOUTUBE_API_KEY=... node videos.mjs                # writes site/data/videos.json
    npx serve site                                     # preview the page (it uses fetch, so file:// does not work)
    node prerender.mjs && npx serve dist               # preview it exactly as published

To preview the YouTube videos list without a key, save https://macsymgit.github.io/canada-trends/data/videos.json as `site/data/videos.json` (git-ignored).

## Publishing

`.github/workflows/weekly.yml` is the only deploy path, and every run tests, runs `videos.mjs` and `prerender.mjs`, and publishes `dist/` (git-ignored).

- **Push to `main`**: goes live immediately. It does not scan, so it costs no credits.
- **Monday schedule or `gh workflow run weekly.yml`**: also runs `scan.mjs`, which spends credits, and commits the new data to `main`. Pull before you work.

`site/googlea8df2ef8d806f948.html` and the `msvalidate.01` tag in `site/index.html` prove ownership to Google Search Console and Bing Webmaster Tools. Keep them, or the site loses its verification.

API keys exist only as GitHub secrets: `FIRECRAWL_API_KEY`, `FIRECRAWL_API_URL` (optional custom server), `YOUTUBE_API_KEY`, `PRODUCTHUNT_TOKEN`, and `AI_API_URL`, `AI_API_KEY` and `AI_MODEL` for the AI summary. An unset secret arrives as an empty string, not undefined.

## Architecture

Two scripts write JSON, and `site/render.mjs` turns it into HTML. They are separate because their data has different storage rules:

- **`scan.mjs`** writes `site/data/<date>.json` and `index.json` (the list of weeks, newest first). These are committed and kept as the archive behind the week picker.
- **`videos.mjs`** writes `site/data/videos.json`. YouTube's policies forbid keeping this data over 30 days, so never commit or archive it. The page shows it only on the newest week and hides it once it is 30 days old. The YouTube terms text in the footer must appear whenever the list does.

`prerender.mjs` writes the newest week into the published HTML, because most AI crawlers do not run JavaScript. The browser renders older weeks and always adds the YouTube videos list: never prerender it, because of the 30-day rule. `render.mjs` runs in both places and builds HTML strings, so every value must go through `esc()`. It also adds a version to the `./render.mjs` address, because browsers cache files for 10 minutes and would otherwise run a new page with an old script. `prerender.mjs` looks for `'./render.mjs'`, `<main id="lists"></main>`, `<div id="summary"></div>` and `Loading…` in `site/index.html` and fails the publish if any is missing.

Both scripts produce the same list shape, which is the contract with the page: `{ name, note, linkText, items: [{ title, value, bar, url, text }] }`. `value`, `bar` (1-100, relative to number 1) and `text` are optional.

`save()` also stores a `summary` string in each week's file: plain text with an opening line, one line per topic, and `AI_CREDIT` last if AI wrote it. `renderSummary()` lays it out. `writeSummary()` asks an OpenAI-compatible server for it and falls back to `summarize()` if none is set up, the call fails or three replies fail the checks. `checkRanks()` ties each "#3 on Google" to the last topic named before it, so `AI_RULES` must keep asking for that wording. A summary problem must never lose a scan, because the scan has already spent credits. Text from the AI must keep saying that AI wrote it. `gh workflow run weekly.yml -f summary_only=true` writes only the newest week's summary again, with no scan.

`summarize()` states only names and ranks, counts Google and YouTube as one list, uses only the Canadian lists, and never includes the YouTube videos list. It reads Google's related searches back from `text`, so keep the `Related: ` format.

`scan(call, getJson, getText, getLaunches)` takes its network functions as arguments, which is how the tests fake them. `call` runs a batch of Firecrawl data-provider requests (`POST /v2/scrape` with an `alexandria` body); `getJson` and `getText` are for free public APIs and pages. `getLaunches` is Product Hunt's API, and is undefined without a token, which drops that list. Sites run in parallel and are isolated: one that fails or returns fewer than 10 items becomes an empty "Could not be updated this week." list, and the scan throws only if every site fails.

Google and YouTube share one pipeline:

1. `mergeTopics` collapses Google's many entries for one story. `nameTopic` gives each topic a `title` to show and a `keyword` to measure on YouTube, which can differ.
2. The top 24 topics are scored by YouTube search interest in groups of 4, because a call takes at most 5 keywords. Scores from separate calls are not comparable, so each call includes the `ANCHOR` term and scores are divided by it.

So the "YouTube" list is a re-ranking of Google's topics, not YouTube's own trending list, and the page must keep saying so.

## Adding a site

Prefer free sources and read their terms first. Etsy was checked and left out; `README.md` says why. Write a function in `scan.mjs` that returns `{ note, linkText, items }` and add it to `sites` in `scan()`. The page renders it without changes, but also:

- Update the tests: they index `lists[n]` by position and assert the exact site names. A new Firecrawl provider needs a case in both fake `call` functions.
- Give it a colour in `site/index.html` with a `[data-site="Name"]` rule, and add it to the data sources in the footer.
- Update the credit cost in `README.md` if it uses Firecrawl.

The Reddit list comes from a third-party provider because Reddit closed its free feeds. Publish only titles, scores, comment counts and links, never usernames or post text.

The X list is parsed from one HTML page on getdaytrends.com. Their terms allow copying trend information but forbid mass extraction, so keep it to that page once per scan, and keep the credit in the note and footer.

## Page layout

Each board is a `section` spanning two rows of the `main` grid through `subgrid`, so the coloured number 1 tiles in a row share one height. Anything that makes one tile taller stretches its neighbours; that is why closed number 1 titles are cut to two lines.
