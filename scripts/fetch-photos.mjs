import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const CATALOG = JSON.parse(await readFile(resolve(ROOT, 'catalog', 'index.json'), 'utf8'))
const PHOTOS_DIR = resolve(ROOT, 'catalog', 'photos')
const MAPPING_PATH = resolve(ROOT, 'catalog', 'photos.json')
const DELAY_MS = Number(process.env.DELAY || 500)

const UA = 'Mozilla/5.0 (quran-audio photo fetcher; contact via GitHub issues)'

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms))

function normalize(name) {
  return String(name)
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[\s\-_ـ«»()（）[\]"']+/g, ' ')
    .trim()
}

async function findThumbnail(name) {
  const url = new URL('https://ar.wikipedia.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'query', list: 'search', srsearch: name, srlimit: '3', format: 'json', origin: '*',
  })
  const res = await fetch(url, { headers: { 'user-agent': UA } }).then((r) => r.json())
  const hits = res?.query?.search || []
  const target = normalize(name)
  for (const hit of hits) {
    if (normalize(hit.title) !== target) continue
    const page = new URL('https://ar.wikipedia.org/w/api.php')
    page.search = new URLSearchParams({
      action: 'query', titles: hit.title, prop: 'pageimages', piprop: 'thumbnail',
      pithumbsize: '400', format: 'json', origin: '*',
    })
    const data = await fetch(page, { headers: { 'user-agent': UA } }).then((r) => r.json())
    for (const key of Object.keys(data?.query?.pages || {})) {
      const thumb = data.query.pages[key]?.thumbnail?.source
      if (thumb) return { title: hit.title, image: thumb }
    }
  }
  return null
}

await mkdir(PHOTOS_DIR, { recursive: true })
const mapping = existsSync(MAPPING_PATH) ? JSON.parse(await readFile(MAPPING_PATH, 'utf8')) : {}

let found = 0
let skipped = 0
let failed = 0

for (const reciter of CATALOG.reciters) {
  const slug = reciter.slug
  if (mapping[slug]) {
    skipped++
    continue
  }
  try {
    const hit = await findThumbnail(reciter.name)
    if (!hit) {
      failed++
      continue
    }
    const clean = extname(new URL(hit.image).pathname).split(/[?#]/)[0] || '.jpg'
    const file = `${slug}${clean}`
    const imageRes = await fetch(hit.image, { headers: { 'user-agent': UA } })
    if (!imageRes.ok) {
      failed++
      continue
    }
    const buffer = Buffer.from(await imageRes.arrayBuffer())
    await writeFile(resolve(PHOTOS_DIR, file), buffer)
    mapping[slug] = { file, title: hit.title, source: 'wikipedia' }
    found++
    await writeFile(MAPPING_PATH, JSON.stringify(mapping, null, 2), 'utf8')
    console.log(`+ ${reciter.name} -> ${file}`)
  } catch (error) {
    failed++
    console.log(`- ${reciter.name}: ${error.message}`)
  }
  await sleep(DELAY_MS)
}

console.log(`\nاكتمل: ${found} صورة، ${skipped} سبق جلبها، ${failed} بدون صورة`)
