import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nameTopic, mergeTopics, scan } from './scan.mjs'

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
const fakeCall = interest => async calls => calls.map(c => c.capability === 'trends/trending_now'
  ? { trends: names.map((n, i) => trend(n, 1000 - i)) }
  : { points: [{ values: c.options.keywords.map(interest) }] })

test('ranks YouTube across separate calls using the shared anchor', async () => {
  // Each call has its own 0-100 scale: the last group is scaled down 10x, anchor included.
  const scale = k => (['igloo', 'jaguar', 'koala', 'lemon'].includes(k) ? 0.1 : 1)
  const { lists } = await scan(async calls => calls.map(c => c.capability === 'trends/trending_now'
    ? { trends: names.map((n, i) => trend(n, 1000 - i)) }
    : { points: [{ values: c.options.keywords.map((k, i, all) => (i ? names.indexOf(k) + 1 : 10) * scale(all[1])) }] }))
  assert.deepEqual(lists[1].items.map(i => i.title), [...names].reverse().slice(0, 10))
  assert.equal(lists[0].items[0].title, 'apple')
})

test('fails instead of publishing a short or unscaled list', async () => {
  await assert.rejects(scan(fakeCall((k, i) => (i ? 5 : 0))), /anchor/)
  await assert.rejects(scan(fakeCall((k, i) => (i > 1 ? 0 : 5))), /only 3 topics/)
})
