# Canada Top 10 Trends

**Live at https://macsymgit.github.io/canada-trends/**

[![The page on January 1, 2027: a short weekly summary above coloured top 10 boards](docs/screenshot.png)](https://macsymgit.github.io/canada-trends/)

<!-- Leave the YouTube videos board out of screenshots: YouTube does not allow keeping its data over 30 days. -->

A static page with the week's top 10 in Canada on Google, YouTube (searches and videos), Reddit (r/canada), X and Wikipedia, plus Hacker News, GitHub and Product Hunt (worldwide), updated every Monday.

- `scan.mjs` gets the data and writes `site/data/<date>.json`. It needs Node 22+ and has no dependencies.
- Each scan also saves a short summary of the topics that made more than one Canadian list. Code builds it from names and ranks, or an AI writes it if you set one up (see AI summary).
- `videos.mjs` gets YouTube's most popular videos in Canada at every publish. YouTube does not allow keeping this data over 30 days, so it is not committed or archived.
- `site/index.html` is the page. It shows whatever lists are in the data file, using `site/render.mjs`.
- `prerender.mjs` copies `site/` to `dist/` with the newest lists written into the HTML, so search engines and AI crawlers that do not run JavaScript can read them. `dist/` is what gets published.
- `.github/workflows/weekly.yml` scans and publishes on Mondays at 12:00 UTC (7 AM Eastern, 8 AM in summer). If one site fails, the page says so and shows the rest. If the whole scan fails, the previous lists stay online. Each scan commits its data to `main`, so pull before you work. A push to `main` republishes the page without scanning.

The YouTube list takes the week's 24 biggest Google topics and ranks them by YouTube search interest. It is not YouTube's own trending list, so topics that are big only on YouTube are missing.

## Setup

1. Add a repository secret named `FIRECRAWL_API_KEY`: `gh secret set FIRECRAWL_API_KEY`
2. In Settings > Pages, set the source to "GitHub Actions".
3. To scan now: `gh workflow run weekly.yml`

One scan uses about 36 Firecrawl credits. Reddit closed its free feeds, so that list comes from a third-party provider through Firecrawl (1 credit). X, Wikipedia, Hacker News and GitHub are free and need no key. X's own trends API is paid, so that list comes from one page on [getdaytrends.com](https://getdaytrends.com/canada/top/longest/week/), which allows copying trend information but not mass extraction. Keep the credit on the page.

For the YouTube videos list, add a secret named `YOUTUBE_API_KEY` (a Google API key with YouTube Data API v3 enabled, free). Without it, the page leaves that list out.

For the Product Hunt list, add a secret named `PRODUCTHUNT_TOKEN` (the developer token of an app made at https://www.producthunt.com/v2/oauth/applications, free). Without it, the page leaves that list out. Their API is for non-commercial use only and asks for a link back.

To use another Firecrawl server, also add a secret named `FIRECRAWL_API_URL`, such as `https://firecrawl.example.com`. GitHub must be able to reach it. The key is then optional. The Google, YouTube and Reddit lists need Firecrawl's data providers, which [a standard self-hosted server does not include](https://docs.firecrawl.dev/contributing/self-host). A server that passes those requests on to Firecrawl's cloud works, but still uses credits.

## Run locally

    node --test
    FIRECRAWL_API_KEY=... node scan.mjs    # a real scan, uses credits; add PRODUCTHUNT_TOKEN=... for that list
    YOUTUBE_API_KEY=... node videos.mjs    # optional, for the YouTube videos list
    npx serve site
    node prerender.mjs && npx serve dist    # the page exactly as published

## Add a site

Write a function in `scan.mjs` that returns `{ note, linkText, items }` and add it to `sites` in `scan()`. The page shows it without changes, but give it a colour and a footer credit in `site/index.html`, and update the tests, which check the list names and order.

Etsy was checked in January 2027 and left out: it has no public trending list, and the free trackers (RankHero, Podezzy, eMarketInsight) forbid scraping.

## AI summary

The summary at the top of the page can be written by any AI server with an OpenAI-compatible API (`/chat/completions`). Add these repository secrets:

    gh secret set AI_API_URL    # base address, such as https://api.openai.com/v1
    gh secret set AI_MODEL      # the model name, as that server spells it
    gh secret set AI_API_KEY    # leave out if the server needs no key

GitHub must be able to reach the address. To try it on the newest week without scanning, so without Firecrawl credits:

    gh workflow run weekly.yml -f summary_only=true

### Change the model or provider

No code change is needed. GitHub never shows a saved secret again, so note the old values first if you may want to go back.

**Another model, same provider:** set the model, then write the summary again.

    gh secret set AI_MODEL
    gh workflow run weekly.yml -f summary_only=true

**Another provider:** set all three before you run it, because a key works only with its own provider. If the new server needs no key, remove the old one with `gh secret delete AI_API_KEY`.

    gh secret set AI_API_URL
    gh secret set AI_MODEL
    gh secret set AI_API_KEY
    gh workflow run weekly.yml -f summary_only=true

| Provider | `AI_API_URL` |
|---|---|
| OpenAI | `https://api.openai.com/v1` |
| Anthropic (Claude) | `https://api.anthropic.com/v1` |
| Google (Gemini) | `https://generativelanguage.googleapis.com/v1beta/openai` |
| OpenRouter (many providers, one key) | `https://openrouter.ai/api/v1` |
| Mistral | `https://api.mistral.ai/v1` |
| Groq | `https://api.groq.com/openai/v1` |
| DeepSeek | `https://api.deepseek.com/v1` |

These addresses answered in January 2027, but no summary has been tested with each one. Copy the model name from the provider's own model list. Any other server works too if it has `/chat/completions`.

**Check that it worked:** the run goes live when it finishes, and the summary on the page then ends with "Summary written by AI from the lists below." If it does not, open the run on GitHub: the warning gives the reason, such as a wrong key or model name, and the log shows each rejected reply. If replies are often rejected for wrong ranks, try a stronger model.

### When the automatic summary is used

The automatic summary, built from names and ranks, is used instead when `AI_API_URL` or `AI_MODEL` is not set, when the server fails or takes over 2 minutes, or when three replies in a row fail the checks. A reply is rejected if it is cut off, too long, has links or formatting, has a number that is not in the data, gives a wrong rank, or describes a rank in words such as "topped". The run then shows a warning with the reason. To turn AI off, delete `AI_MODEL`: `gh secret delete AI_MODEL`.

The checks cover ranks, not everything: a real search count next to the wrong topic, or a claim with no number, can still get through. Nobody reads the text before it is published. Only the titles, scores and notes of the five Canadian lists are sent. The sources' terms on sending titles to an AI service have not been checked.
