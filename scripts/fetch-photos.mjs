import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const CATALOG = JSON.parse(await readFile(resolve(ROOT, 'catalog', 'index.json'), 'utf8'))
const PHOTOS_DIR = resolve(ROOT, 'catalog', 'photos')
const MAPPING_PATH = resolve(ROOT, 'catalog', 'photos.json')
const DELAY_MS = Number(process.env.DELAY || 1200)
const BLOCK_WAIT_MS = Number(process.env.BLOCK_WAIT || 45_000)

const UA = 'quran-audio-photo-fetcher/1.0 (https://github.com/Gamingmonster2/quran-audio)'

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms))

async function getJson(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, { headers: { 'user-agent': UA } })
    const text = await res.text()
    try {
      return JSON.parse(text)
    } catch {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      console.log(`! حظر مؤقت (محاولة ${attempt})، انتظار ${BLOCK_WAIT_MS / 1000} ثانية…`)
      await sleep(BLOCK_WAIT_MS)
    }
  }
  throw new Error('blocked repeatedly')
}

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
  const res = await getJson(url)
  const hits = res?.query?.search || []
  const target = normalize(name)
  for (const hit of hits) {
    if (normalize(hit.title) !== target) continue
    const page = new URL('https://ar.wikipedia.org/w/api.php')
    page.search = new URLSearchParams({
      action: 'query', titles: hit.title, prop: 'pageimages', piprop: 'thumbnail',
      pithumbsize: '400', format: 'json', origin: '*',
    })
    const data = await getJson(page)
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
  const key = String(reciter.id)
  if (mapping[key]) {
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
    const file = `reciter-${reciter.id}${clean}`
    const imageRes = await fetch(hit.image, { headers: { 'user-agent': UA } })
    if (!imageRes.ok) {
      failed++
      continue
    }
    const buffer = Buffer.from(await imageRes.arrayBuffer())
    await writeFile(resolve(PHOTOS_DIR, file), buffer)
    mapping[key] = { file, title: hit.title, source: 'wikipedia' }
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
