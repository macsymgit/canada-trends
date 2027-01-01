// Weekly scan: builds site/data/<date>.json. Run: FIRECRAWL_API_KEY=... node scan.mjs
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const GEO = 'CA'
const TOP = 10
// Scores from separate YouTube calls are only comparable through a term they all share.
const ANCHOR = 'nhl'
const DATA_DIR = fileURLToPath(new URL('./site/data/', import.meta.url))

const STOP = new Set(('a an and at by de des du en et for from how in is la le les live de news now of on or results ' +
  'schedule score scores the to today tonight update vs what when where who why with 2026 2027 2028 canada canadian').split(' '))

const searchesOf = t => new Set([t.term, ...t.related_queries].map(q => q.toLowerCase()))

// Too vague to stand for a topic alone, but fine inside a phrase ("new year's eve").
const VAGUE = new Set('day game games million new time winner winning year'.split(' '))

// Every run of 1-3 words that does not start or end with a filler word.
function phrases(text) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}'’-]+/gu) ?? []
  const out = new Set()
  for (let i = 0; i < words.length; i++)
    for (let n = 1; n <= 3 && i + n <= words.length; n++)
      if (!STOP.has(words[i]) && !STOP.has(words[i + n - 1]) && !(n === 1 && VAGUE.has(words[i]))) out.add(words.slice(i, i + n).join(' '))
  return out
}

// title: what the page shows. Google's own name, unless almost none of the trend's searches use it
// ("exact time" for the Harry Potter show); then the phrase most of them share.
// keyword: what to measure on YouTube. Shorter than the title only if most searches share the short form.
export function nameTopic(trend) {
  const searches = searchesOf(trend)
  const term = trend.term.toLowerCase()
  const counts = new Map()
  for (const s of searches) for (const p of phrases(s)) counts.set(p, (counts.get(p) ?? 0) + 1)
  const best = candidates => candidates
    .filter(p => counts.get(p) >= 0.6 * searches.size)
    .sort((a, b) => counts.get(b) * b.split(' ').length - counts.get(a) * a.split(' ').length)[0]
  const own = [...phrases(term)]
  const misnamed = searches.size >= 5 && !own.some(p => counts.get(p) >= 0.15 * searches.size)
  const shared = best([...counts.keys()])
  if (misnamed && shared) return { title: shared, keyword: shared }
  return { title: term, keyword: best(own) ?? term }
}

const contains = (a, b) => ` ${a} `.includes(` ${b} `)

// Google lists one story many times ("world juniors", "world junior schedule", ...).
export function mergeTopics(trends) {
  const topics = []
  for (const t of [...trends].sort((a, b) => b.search_volume - a.search_volume)) {
    const searches = searchesOf(t)
    const { title, keyword } = nameTopic(t)
    const same = topics.some(o => !searches.isDisjointFrom(o.searches) || contains(title, o.keyword) || contains(o.title, keyword) ||
      [...o.searches].filter(q => contains(q, keyword)).length >= o.searches.size / 2)
    if (!same) topics.push({ title, keyword, searches, volume: t.search_volume, related: t.related_queries.filter(q => q.toLowerCase() !== title) })
  }
  return topics
}

function googleList(topics) {
  const top = topics.slice(0, TOP)
  return {
    id: 'google',
    name: 'Google',
    note: 'Biggest rising searches in Canada over the past 7 days.',
    items: top.map(t => ({
      title: t.title,
      value: `${t.volume.toLocaleString('en-CA')}+ searches`,
      bar: Math.round((t.volume / top[0].volume) * 100),
      url: `https://www.google.com/search?${new URLSearchParams({ q: t.title, gl: GEO.toLowerCase() })}`,
      related: t.related.slice(0, 6),
    })),
  }
}

async function youtubeList(topics, call) {
  // shortcut: candidates come from Google's list, so YouTube-only topics are missed; upgrade if a YouTube trending source appears.
  const pool = topics.slice(0, 24)
  const groups = []
  for (let i = 0; i < pool.length; i += 4) groups.push(pool.slice(i, i + 4))
  const results = await call(groups.map(g => ({
    provider: 'firecrawl-trends',
    capability: 'trends/interest_over_time',
    options: { geo: GEO, property: 'youtube', time: 'now 7-d', keywords: [ANCHOR, ...g.map(t => t.keyword.replaceAll(',', ' '))] },
  })))
  const scored = results.flatMap(({ points }, g) => {
    const total = i => points.reduce((sum, p) => sum + p.values[i], 0)
    if (!total(0)) throw new Error(`No YouTube data for the anchor term "${ANCHOR}"`)
    return groups[g].map((topic, i) => ({ topic, score: total(i + 1) / total(0) }))
  })
  const top = scored.filter(s => s.score > 0).sort((a, b) => b.score - a.score).slice(0, TOP)
  return {
    id: 'youtube',
    name: 'YouTube',
    note: "This week's big Google topics, ranked by how much Canadians searched for them on YouTube. Not YouTube's own trending list.",
    items: top.map(({ topic, score }) => ({
      title: topic.title,
      bar: Math.max(1, Math.round((score / top[0].score) * 100)),
      url: `https://www.youtube.com/results?${new URLSearchParams({ search_query: topic.title })}`,
      related: topic.related.slice(0, 6),
    })),
  }
}

// To add a site, write a function that returns { id, name, note, items } and add it to `lists`.
export async function scan(call) {
  const [{ trends }] = await call([{ provider: 'firecrawl-trends', capability: 'trends/trending_now', options: { geo: GEO, hours: 168 } }])
  const topics = mergeTopics(trends)
  const lists = [googleList(topics), await youtubeList(topics, call)]
  for (const l of lists) if (l.items.length < TOP) throw new Error(`${l.name}: only ${l.items.length} topics found`)
  return { updated: new Date().toISOString(), lists }
}

export async function save(result) {
  const date = new Date(result.updated).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' })
  await mkdir(DATA_DIR, { recursive: true })
  await writeFile(`${DATA_DIR}${date}.json`, JSON.stringify(result, null, 1))
  const weeks = (await readdir(DATA_DIR)).filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).map(f => f.slice(0, 10)).sort().reverse()
  await writeFile(`${DATA_DIR}index.json`, JSON.stringify(weeks))
  return date
}

async function firecrawl(calls) {
  const res = await fetch('https://api.firecrawl.dev/v2/scrape', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ alexandria: calls }),
    signal: AbortSignal.timeout(180_000),
  })
  const body = await res.text()
  if (!res.ok) throw new Error(`Firecrawl returned ${res.status}: ${body.slice(0, 500)}`)
  return JSON.parse(body).data.alexandria.map(r => {
    if (r.error || !r.data) throw new Error(`Firecrawl ${r.capability} failed: ${JSON.stringify(r.error ?? r).slice(0, 500)}`)
    return r.data
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.FIRECRAWL_API_KEY) throw new Error('Set FIRECRAWL_API_KEY first')
  console.log('Saved', await save(await scan(firecrawl)))
}
