import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { prerender } from './prerender.mjs'

const page = await readFile(new URL('./site/index.html', import.meta.url), 'utf8')
const week = { updated: '2027-01-01T12:00:00Z', summary: "Canada's week.\nCuba <i>ranked</i> #2.\nSummary written by AI from the lists below.", lists: [
  { name: 'Reddit', note: 'Top posts.', linkText: 'Open', items: [
    { title: `<img src=x onerror="alert(1)"> & 'costs' $& $1`, value: '9 points', bar: 100, url: 'https://example.com/?a=1&b="2"', text: '<b>3 comments</b>' },
    { title: 'Second', url: 'https://example.com/2' },
  ] },
  { name: 'X', note: 'Could not be updated this week.', items: [] },
] }

test('puts the newest lists in the page, escaped', () => {
  const html = prerender(page, '2027-01-01', week, 'script')
  assert.ok(html.includes('<main id="lists" data-week="2027-01-01">'))
  assert.ok(html.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#39;costs&#39; $&amp; $1'))
  assert.ok(html.includes('href="https://example.com/?a=1&amp;b=&quot;2&quot;"'))
  assert.ok(html.includes('&lt;b&gt;3 comments&lt;/b&gt;'))
  assert.ok(html.includes('Second') && html.includes('Could not be updated this week.'))
  assert.ok(html.includes('<p>Canada&#39;s week.</p><ul><li>Cuba &lt;i&gt;ranked&lt;/i&gt; <b>#2</b>.</li></ul><p class="credit">Summary written by AI from the lists below.</p></div>'))
  assert.match(html, /Last updated Friday, January 1, 2027.* ET/)
  assert.ok(!html.includes('<img') && !html.includes('undefined') && !html.includes('Loading…'))
})

test('leaves a place for YouTube videos but never their data', () => {
  const html = prerender(page, '2027-01-01', { ...week, lists: [...week.lists, { ...week.lists[1], name: 'GitHub' }] }, 'script')
  assert.match(html, /data-site="X".*<section id="videos"><\/section>.*data-site="GitHub"/s)
})

test('fails rather than publish an empty page', () => {
  assert.throws(() => prerender('<main></main>', '2027-01-01', week, 'script'), /not found/)
})

test('gives render.mjs a new address when it changes, so browsers never mix versions', () => {
  const address = script => prerender(page, '2027-01-01', week, script).match(/'\.\/render\.mjs\?v=\w{8}'/)?.[0]
  assert.ok(address('old'))
  assert.equal(address('old'), address('old'))
  assert.notEqual(address('old'), address('new'))
})
