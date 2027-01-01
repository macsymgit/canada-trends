import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { nameTopic, mergeTopics, scan, summarize, checkRanks, writeSummary } from './scan.mjs'
import { videoList } from './videos.mjs'

const trend = (term, search_volume, related_queries = []) => ({ term, search_volume, related_queries })

test("keeps Google's name unless the searches are about something else", () => {
  assert.deepEqual(nameTopic(trend('exact time', 1, ['harry potter show', 'harry potter cast', 'new harry potter', 'harry potter hbo', 'harry potter', 'harry potter review', 'boycott'])),
    { title: 'harry potter', keyword: 'harry potter' })
  assert.deepEqual(nameTopic(trend('cuba strikes', 1, ['cuba news', 'cuba', 'airstrike'])), { title: 'cuba strikes', keyword: 'cuba' })
  assert.deepEqual(nameTopic(trend('neeraj datta', 1, ['neeraj datta ottawa', 'ottawa nurse', 'ottawa stabbing', 'ottawa police'])), { title: 'neeraj datta', keyword: 'neeraj datta' })
  assert.equal(nameTopic(trend('tempête hivernale', 1)).title, 'tempête hivernale')
})

test('merges repeats of one story and keeps the biggest', () => {
  const topics = mergeTopics([
    trend('world junior schedule', 50, ['world juniors']),
    trend('world juniors', 200, ['wjc']),
    trend('lotto max winning numbers', 90, ['lotto max', 'lotto max results']),
    trend('best buy', 80),
    trend('best buy hours', 70),
    trend('90 million winner', 300, ['who won lotto max', 'lotto max jackpot']),
  ])
  assert.deepEqual(topics.map(t => [t.title, t.volume]), [['90 million winner', 300], ['world juniors', 200], ['best buy', 80]])
})

const names = ['apple', 'banana', 'cherry', 'dragon', 'eagle', 'falcon', 'grape', 'hotel', 'igloo', 'jaguar', 'koala', 'lemon']
const posts = names.map((n, i) => ({ title: n, score: i + 1, num_comments: 3, permalink: `/r/canada/${n}`, over_18: n === 'lemon', author: 'someone' }))
const fakeCall = interest => async calls => calls.map(c => c.capability === 'trends/trending_now'
  ? { trends: names.map((n, i) => trend(n, 1000 - i)) }
  : c.provider === 'scrapecreators' ? { posts } : { points: [{ values: c.options.keywords.map(interest) }] })

const title = s => s[0].toUpperCase() + s.slice(1)
// Yesterday's Wikipedia list is not out yet; the other days each list the same articles plus pages that are not articles.
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10).replaceAll('-', '/')
const wikiDay = url => {
  if (url.endsWith(day(1))) throw new Error('404')
  const page = (article, views_ceil, project = 'en.wikipedia') => ({ article, views_ceil, project })
  return { items: [{ articles: [page('Main_Page', 9e5), page('Special:Search', 9e5), page('Wikipédia:Accueil_principal', 9e5, 'fr.wikipedia'), page('Deaths_in_2026', 9e5),
    page('Thank_You/en', 9e5, 'thankyou.wikipedia'), page('Dune:_Part_Three', 2000), page('Who?', 100, 'fr.wikipedia'), ...names.map(n => page(n, 200))] }] }
}
const fakeJson = async url => url.includes('wikimedia') ? wikiDay(url) : url.includes('algolia')
  ? { hits: names.map((n, i) => ({ title: n, points: i + 1, objectID: `${i}`, num_comments: 2, url: i ? 'https://www.example.com/a' : undefined })) }
  : { items: names.slice(0, 10).map((n, i) => ({ full_name: `a/${n}`, stargazers_count: 100 - i, html_url: `https://github.com/a/${n}`, description: null, language: 'Go' })) }

const fakeText = async () => names.map((n, i) => `<tr><th scope="row" class="pos">${i + 1}</th><td class="main"><a href="/canada/trend/%23${n}%C3%A9/">#${n}é</a></td>` +
  `<td class="details small text-muted text-right">${i ? '1 day' : '4 days'}</td></tr>`).join('')

test('ranks YouTube across separate calls using the shared anchor', async () => {
  // Each call has its own 0-100 scale: the last group is scaled down 10x, anchor included.
  const scale = k => (['igloo', 'jaguar', 'koala', 'lemon'].includes(k) ? 0.1 : 1)
  const { lists } = await scan(async calls => calls.map(c => c.capability === 'trends/trending_now'
    ? { trends: names.map((n, i) => trend(n, 1000 - i)) }
    : c.provider === 'scrapecreators' ? { posts } : { points: [{ values: c.options.keywords.map((k, i, all) => (i ? names.indexOf(k) + 1 : 10) * scale(all[1])) }] }), fakeJson, fakeText)
  assert.deepEqual(lists[1].items.map(i => i.title), [...names].reverse().slice(0, 10).map(title))
  assert.equal(lists[0].items[0].title, 'Apple')
  assert.deepEqual(lists[2].items[0], { title: 'koala', value: '11 points', bar: 100, url: 'https://www.reddit.com/r/canada/koala', text: '3 comments' })
  assert.equal(lists[3].items.length, 10)
  assert.deepEqual(lists[3].items[0], { title: '#appleé', value: '4 days', bar: 100, url: 'https://x.com/search?q=%23apple%C3%A9' })
  assert.equal(lists[3].items[1].bar, 25)
  assert.deepEqual(lists[4].items[0], { title: 'Dune: Part Three', value: '14,000 views', bar: 100, url: 'https://en.wikipedia.org/wiki/Dune%3A_Part_Three' })
  assert.deepEqual(lists[4].items.slice(1).map(i => i.title), names.slice(0, 9))
  assert.deepEqual([lists[5].items[0].title, lists[5].items[0].text], ['lemon', '2 comments, from example.com'])
  assert.deepEqual([lists[6].items[0].title, lists[6].items[0].text], ['a/apple', 'Language: Go'])
})

test('a failing or short site does not block the others', async t => {
  t.mock.method(console, 'log', () => {}) // GitHub would show these expected warnings as real ones
  const filled = ({ lists }) => lists.filter(l => l.items.length).map(l => l.name)
  const good = fakeCall(() => 5)
  const down = async () => { throw new Error('down') }
  assert.deepEqual(filled(await scan(good, fakeJson, fakeText)), ['Google', 'YouTube', 'Reddit', 'X', 'Wikipedia', 'Hacker News', 'GitHub'])
  assert.deepEqual(filled(await scan(fakeCall((k, i) => (i ? 5 : 0)), fakeJson, fakeText)), ['Google', 'Reddit', 'X', 'Wikipedia', 'Hacker News', 'GitHub'])
  assert.deepEqual(filled(await scan(fakeCall((k, i) => (i > 1 ? 0 : 5)), fakeJson, fakeText)), ['Google', 'Reddit', 'X', 'Wikipedia', 'Hacker News', 'GitHub'])
  assert.deepEqual(filled(await scan(good, down, down)), ['Google', 'YouTube', 'Reddit'])
  assert.deepEqual(filled(await scan(down, fakeJson, fakeText)), ['X', 'Wikipedia', 'Hacker News', 'GitHub'])
  await assert.rejects(scan(down, down, down), /Every site failed/)
})

test('adds Product Hunt only when it has a token', async () => {
  const good = fakeCall(() => 5)
  const launches = names.slice(0, 10).map((n, i) => ({ name: n, tagline: `About ${n}`, votesCount: 1000 - i, commentsCount: 7, url: `https://www.producthunt.com/products/${n}?utm_campaign=x` }))
  const last = async getLaunches => (await scan(good, fakeJson, fakeText, getLaunches)).lists.at(-1)
  assert.equal((await last()).name, 'GitHub')
  const list = await last(async () => launches)
  assert.equal(list.name, 'Product Hunt')
  assert.deepEqual(list.items[0], { title: 'apple', value: '1,000 votes', bar: 100, url: 'https://www.producthunt.com/products/apple', text: 'About apple | 7 comments' })
})

test('lists YouTube videos, with or without a view count', () => {
  const video = { id: 'abc', snippet: { title: 'Song', channelTitle: 'Band' } }
  const [shown, hidden] = videoList([{ ...video, statistics: { viewCount: '1234567' } }, { ...video, statistics: {} }]).items
  assert.deepEqual(shown, { title: 'Song', value: '1.2M views', url: 'https://www.youtube.com/watch?v=abc', text: 'By Band' })
  assert.equal(hidden.value, '')
})

test('sums up the topics on more than one list', () => {
  const list = (name, ...titles) => ({ name, items: titles.map(t => Array.isArray(t) ? { title: t[0], text: `Related: ${t[1]}` } : { title: t }) })
  const lists = [
    list('Google', 'Best Buy', ['Cuba Strikes', 'cuba news, cuba, us cuba'], 'World Juniors', "New Year's Eve"),
    list('YouTube', 'Best Buy', 'Harry Potter', 'World Juniors'),
    list('Reddit', 'PM condemns strikes on Cuba', 'Cubans in Canada', 'The situation in Cuba', 'Canada at the World Juniors'),
    list('X', '#worldjuniors', '#Leafs'),
    list('Wikipedia', 'Harry Potter (TV series)', '2027 World Junior Ice Hockey Championships'),
    list('GitHub', 'someone/best-buy'),
  ]
  const text = "Here is what showed up on more than one list in Canada this week.\nWorld Juniors ranked #3 on Google, #1 on X and #2 on Wikipedia, and appeared in r/canada's #4 post.\n" +
    "Cuba ranked #2 on Google and appeared in 2 of r/canada's top 10 posts, including #1.\nHarry Potter ranked #2 in YouTube searches and #1 on Wikipedia."
  assert.equal(summarize(lists), text)
  assert.equal(summarize(lists, [list('Google', 'New Years Eve', 'Best Buy')]), `${text}\nStill in Google's top 10 since the last update: Best Buy and New Year's Eve.`)
  assert.equal(summarize([list('Google', 'Best Buy'), list('YouTube', 'Best Buy'), list('Reddit')]), '')
})

test('uses the AI summary only when it is available and passes the checks', async t => {
  t.mock.method(console, 'log', () => {})
  const items = (...titles) => titles.map(title => ({ title, value: '500,000+ searches' }))
  const lists = [{ name: 'Google', note: 'Searches.', items: items('Cuba') }, { name: 'Reddit', note: 'Posts.', items: items('Cuba news') }, { name: 'GitHub', note: 'Projects.', items: items('secret/repo') }]
  const facts = summarize(lists)
  assert.match(facts, /^Here is what showed up/)
  const withReply = reply => writeSummary(lists, undefined, async () => reply)

  let sent
  await writeSummary(lists, undefined, async (rules, data) => { sent = data; return 'Cuba ranked #1 on Google.' })
  assert.ok(sent.includes('1. Cuba (500,000+ searches)') && sent.includes(facts) && !sent.includes('secret/repo'))
  assert.equal(await withReply('<think>It has 99 parts</think>\nCuba was on our minds.\n\n- Cuba ranked #1  on Google with 500,000 searches.\n'), 'Cuba was on our minds.\nCuba ranked #1 on Google with 500,000 searches.\nSummary written by AI from the lists below.')

  assert.equal(await writeSummary(lists), facts)
  assert.equal(await writeSummary(lists, undefined, async () => { throw new Error('offline') }), facts)
  for (const bad of ['', undefined, 'Cuba had 750,000 searches.', 'Cuba had and then', '**Cuba** trended.', 'See https://example.com.', 'Cuba trended. '.repeat(100), 'Cuba ranked #2 on Google.', 'Cuba was on our minds.\nIt ranked #1 on Google.'])
    assert.equal(await withReply(bad), facts, String(bad).slice(0, 40))
})

test('gives the AI another try, with the reason', async t => {
  t.mock.method(console, 'log', () => {})
  const lists = [{ name: 'Google', note: '', items: [{ title: 'Cuba' }, { title: 'Best Buy' }] }]
  const asked = []
  const text = await writeSummary(lists, undefined, async (rules, data) => { asked.push(data); return asked.length === 1 ? 'Best Buy ranked #1 on Google.' : 'Cuba ranked #1 on Google.' })
  assert.match(text, /^Cuba ranked #1 on Google\.\nSummary written by AI/)
  assert.ok(asked.length === 2 && asked[1].includes('Best Buy is not #1 on Google'))
})

test('checks every rank in the AI summary against the lists', async () => {
  const { lists } = JSON.parse(await readFile(new URL('./site/data/2027-01-01.json', import.meta.url), 'utf8'))
  const ok = text => assert.doesNotThrow(() => checkRanks(text, lists), text)
  const wrong = (text, reason) => assert.throws(() => checkRanks(text, lists), reason, text)

  ok(summarize(lists))
  ok("World Juniors ranked #3 on Google, #1 on X and #10 on Wikipedia, while Cuba Strikes ranked #2 on Google and appeared in three of r/canada's top 10 posts, including #1.")
  ok("New Year's Eve was #1 on Google, with Cuba Strikes #1 in YouTube searches, #worldjuniors #1 on X and Werwulf #1 on Wikipedia.")
  ok('PM Carney condemns U.S. strikes on Cuba was #1 on r/canada.')

  // The first two are what the AI really wrote on 2027-01-01.
  wrong("On YouTube, Cuba Strikes and New Year's Eve topped Google topic searches among Canadians.", /"topped"/)
  wrong("New Year's Eve was #1 on Google, and #1 on X #1 #worldjuniors trended for 6 days.", /New Year's Eve is not #1 on X/)
  wrong("New Year's Eve ranked #2 in YouTube searches.", /not #2 on YouTube/)
  wrong('World Juniors ranked #2 on Google, while Cuba ranked #3 on Google.', /World Juniors is not #2/)
  wrong("Cuba appeared in 4 of r/canada's top 10 posts.", /in 3 of/)
  wrong("Cuba appeared in 3 of r/canada's top 10 posts, including #2.", /not #2 on Reddit/)
  wrong('Best Buy ranked #10 on Google. The #1 trends on the other lists were #worldjuniors on X and Werwulf on Wikipedia.', /right after its topic/)
  // Also real: only the #1 post was about that.
  wrong("Cuba Strikes came up #2 on Google, and 3 of r/canada's top 10 posts, including #1, were about PM Carney condemning U.S. strikes on Cuba.", /what several posts were about/)
  wrong('Something else ranked #1 on Google.', /the topic is not #1/)
  wrong('Cuba ranked #11 on Google.', /not #11/)
  wrong('The most read article was Werwulf.', /"most"/)
})
