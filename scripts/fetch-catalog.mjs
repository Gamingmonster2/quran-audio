import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const API = 'https://mp3quran.net/api/v3'

async function getJson(path) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'user-agent': 'Mozilla/5.0 (quran-audio catalog fetcher)' },
  })
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}`)
  return res.json()
}

const [riwayatRes, suwarRes, recitersRes] = await Promise.all([
  getJson('/riwayat?language=ar'),
  getJson('/suwar?language=ar'),
  getJson('/reciters?language=ar'),
])

const riwayat = riwayatRes.riwayat || []
const riwayatMap = new Map(riwayat.map((r) => [r.id, r.name]))
const suwar = (suwarRes.suwar || []).map((s) => ({ id: s.id, name: s.name }))

function arabicSlug(name, fallback) {
  const slug = String(name)
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/^((الشيخ|القارئ|الأستاذ|أستاذ|الدكتور)\s+)+/g, '')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
  return slug || fallback
}

const slugCounts = new Map()

const reciters = (recitersRes.reciters || [])
  .map((reciter) => {
    const moshafs = (reciter.moshaf || [])
      .map((m) => ({
        id: m.id,
        name: m.name || '',
        rewayaId: m.rewaya_id,
        rewaya: riwayatMap.get(m.rewaya_id) || 'رواية أخرى',
        server: String(m.server || '').replace(/\/+$/, ''),
        surahs: String(m.surah_list || '')
          .split(',')
          .map((value) => Number(value))
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= 114),
      }))
      .filter((m) => m.server && m.surahs.length > 0)

    let slug = arabicSlug(reciter.name || '', `reciter-${reciter.id}`)
    const count = slugCounts.get(slug) || 0
    slugCounts.set(slug, count + 1)
    if (count > 0) slug = `${slug}-${reciter.id}`

    return {
      id: reciter.id,
      slug,
      name: reciter.name || '',
      letter: reciter.letter || '',
      moshafs,
    }
  })
  .filter((r) => r.moshafs.length > 0)

const catalog = {
  generatedAt: new Date().toISOString(),
  source: 'https://mp3quran.net/api/v3',
  sourceSite: 'https://2.com.ly',
  suwar,
  riwayat,
  reciters,
  stats: {
    reciters: reciters.length,
    moshafs: reciters.reduce((sum, r) => sum + r.moshafs.length, 0),
    riwayat: riwayat.length,
  },
}

await mkdir(resolve(ROOT, 'catalog'), { recursive: true })
await writeFile(resolve(ROOT, 'catalog', 'index.json'), JSON.stringify(catalog, null, 2), 'utf8')

console.log(
  `تم الحفظ: ${catalog.stats.reciters} قارئ · ${catalog.stats.moshafs} مصحف · ${catalog.stats.riwayat} رواية`,
)
