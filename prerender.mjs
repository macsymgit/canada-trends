// Copies site/ to dist/ with the newest week's lists written into the HTML, because most AI crawlers do not run JavaScript.
// Run at every publish: node prerender.mjs
import { createHash } from 'node:crypto'
import { cp, readFile, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { renderLists, renderSummary, updatedText } from './site/render.mjs'

// YouTube's data may not be kept over 30 days, so the HTML only holds its place and the browser fills it in.
const VIDEOS_SLOT = '<section id="videos"></section>'

export function prerender(page, week, { updated, summary, lists }, script) {
  const fill = (html, from, to) => {
    if (!html.includes(from)) throw new Error(`${from} not found in index.html`)
    return html.replace(from, () => to)
  }
  const html = fill(page, '<main id="lists"></main>', `<main id="lists" data-week="${week}">\n${renderLists(lists, VIDEOS_SLOT)}\n</main>`)
  // Browsers keep files for 10 minutes. A new address for each version stops them from running a new page with an old script.
  const version = createHash('sha256').update(script).digest('hex').slice(0, 8)
  return fill(fill(fill(html, "'./render.mjs'", `'./render.mjs?v=${version}'`), 'Loading…', updatedText(updated)), '<div id="summary"></div>', `<div id="summary">${renderSummary(summary)}</div>`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const SITE = new URL('./site/', import.meta.url), DIST = new URL('./dist/', import.meta.url)
  const read = path => readFile(new URL(path, SITE), 'utf8')
  const [newest] = JSON.parse(await read('data/index.json'))
  const html = prerender(await read('index.html'), newest, JSON.parse(await read(`data/${newest}.json`)), await read('render.mjs'))
  await rm(DIST, { recursive: true, force: true })
  await cp(SITE, DIST, { recursive: true })
  await writeFile(new URL('index.html', DIST), html)
  console.log(`Prerendered ${newest}`)
}
