// Turns the lists into HTML. Used by the page and, at publish time, by prerender.mjs.
// Titles and text come from other sites, so everything goes through esc().
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESCAPES[c])

const topic = (item, rank, linkText) => `<li><details><summary${item.bar ? ` style="--size:${esc(item.bar)}%"` : ''}>` +
  `<span class="rank">${rank}</span> <span class="title">${esc(item.title)}</span> <span class="value">${esc(item.value)}</span></summary>` +
  `<div class="more">${item.text ? `<p>${esc(item.text)}</p>` : ''}<a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(linkText)}</a></div></details></li>`

export function renderList({ name, note, linkText, items }) {
  const [top = '', ...others] = items.map((item, i) => topic(item, i + 1, linkText))
  return `<section data-site="${esc(name)}"><div class="lead"><h2>${esc(name)}</h2><p class="note">${esc(note)}</p><ol>${top}</ol></div>` +
    `<ol start="2">${others.join('')}</ol></section>`
}

export const updatedText = updated =>
  `Last updated ${new Date(updated).toLocaleString('en-CA', { dateStyle: 'full', timeStyle: 'short', timeZone: 'America/Toronto' })} ET`

export const AI_CREDIT = 'Summary written by AI from the lists below.'

// The summary is plain text: an opening line, then one line per topic, then the credit if AI wrote it.
export function renderSummary(summary) {
  const lines = (summary ?? '').split('\n').filter(Boolean)
  if (!lines.length) return ''
  const credit = lines.at(-1) === AI_CREDIT ? `<p class="credit">${lines.pop()}</p>` : ''
  // Not after "&", so that esc()'s own "&#39;" is left alone.
  const [opening, ...topics] = lines.map(line => esc(line).replace(/(?<!&)#\d+(?!\w)/g, '<b>$&</b>'))
  return `<h2>This week at a glance</h2><p>${opening}</p>${topics.length ? `<ul>${topics.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}${credit}`
}

// videos is the HTML for the YouTube videos list, which goes third.
export const renderLists = (lists, videos = '') => lists.map(renderList).toSpliced(2, 0, videos).join('\n')
