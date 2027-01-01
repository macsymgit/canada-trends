// Writes site/data/videos.json with YouTube's most popular videos in Canada. Runs at every publish.
// YouTube's policies forbid keeping this data over 30 days, so the file is git-ignored and never archived.
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const FILE = fileURLToPath(new URL('./site/data/videos.json', import.meta.url))

export const videoList = videos => ({
  name: 'YouTube videos',
  note: "YouTube's most popular videos in Canada right now. Mostly music, movies and gaming.",
  linkText: 'Watch on YouTube',
  items: videos.map(({ id, snippet, statistics }) => ({
    title: snippet.title,
    // Channels can hide their view count.
    value: statistics?.viewCount ? `${Number(statistics.viewCount).toLocaleString('en-CA', { notation: 'compact' })} views` : '',
    url: `https://www.youtube.com/watch?v=${id}`,
    text: `By ${snippet.channelTitle}`,
  })),
})

async function fetchVideos(key) {
  const query = new URLSearchParams({ part: 'snippet,statistics', chart: 'mostPopular', regionCode: 'CA', maxResults: 10 })
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${query}`, { headers: { 'X-Goog-Api-Key': key }, signal: AbortSignal.timeout(30_000) })
  const body = await res.json()
  if (!res.ok) throw new Error(`YouTube returned ${res.status}: ${body.error?.message}`)
  if (!body.items.length) throw new Error('YouTube returned no videos')
  return videoList(body.items)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const key = process.env.YOUTUBE_API_KEY
  // Without a key the page leaves this list out. A failure must not stop the other lists from publishing.
  const list = key ? await fetchVideos(key).catch(err => {
    console.log(`::warning::YouTube videos: ${err.message}`)
    return { name: 'YouTube videos', note: 'Could not be updated this week.', items: [] }
  }) : null
  await mkdir(new URL('./site/data/', import.meta.url), { recursive: true })
  await writeFile(FILE, JSON.stringify(list && { updated: new Date().toISOString(), ...list }))
  console.log(list ? `Videos: ${list.items.length}` : 'Videos: skipped, YOUTUBE_API_KEY is not set')
}
