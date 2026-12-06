import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { transform } from 'esbuild'

const ROOT = resolve(import.meta.dirname, '..')
const DIST = resolve(ROOT, 'dist')
const SRC = resolve(ROOT, 'src')
const SITE = 'https://mp3.qurancomplex.ly'
const MAIN_SITE = 'https://qurancomplex.ly'
const SOURCE_SITE = 'https://2.com.ly'
const API_SITE = 'https://mp3quran.net'

const catalog = JSON.parse(await readFile(resolve(ROOT, 'catalog', 'index.json'), 'utf8'))
const reciters = catalog.reciters || []
const suwar = catalog.suwar || []
const riwayat = catalog.riwayat || []

const photosPath = resolve(ROOT, 'catalog', 'photos.json')
const photos = existsSync(photosPath) ? JSON.parse(await readFile(photosPath, 'utf8')) : {}

const PALETTES = [
  ['#0f4c3a', '#b8892b'],
  ['#163b4a', '#c9a227'],
  ['#3d2b1f', '#d8b36a'],
  ['#1f3a5f', '#c7a45a'],
  ['#4a2c2a', '#d5a65a'],
  ['#2f4f3e', '#d9c27a'],
]

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]))
}

function paletteFor(value) {
  let hash = 0
  for (const char of String(value)) hash = (hash * 31 + char.codePointAt(0)) % 997
  return PALETTES[hash % PALETTES.length]
}

function arabicDigits(value) {
  return String(value).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
}

function surahFileUrl(moshaf, number) {
  return `${moshaf.server}/${String(number).padStart(3, '0')}.mp3`
}

function coverStyle(reciter) {
  const [a, b] = paletteFor(reciter.slug)
  return `--cover-a:${a};--cover-b:${b}`
}

function photoFor(reciter) {
  const entry = photos[String(reciter.id)] || photos[reciter.slug]
  if (!entry || !entry.file) return null
  const file = resolve(ROOT, 'catalog', 'photos', entry.file)
  return existsSync(file) ? entry : null
}

function mediaHtml(reciter, large = false) {
  const photo = photoFor(reciter)
  const className = large ? 'media media--large' : 'media'
  const src = photo ? `/photos/${photo.file}` : '/avatar.svg'
  return `<span class="${className}" style="${coverStyle(reciter)}">
    <img class="media__avatar${large ? ' media__avatar--large' : ''}" src="${src}" alt="صورة ${escapeHtml(reciter.name)}" width="${large ? 160 : 96}" height="${large ? 160 : 96}" loading="${large ? 'eager' : 'lazy'}" decoding="async">
  </span>`
}

function reciterCard(reciter) {
  const moshafs = reciter.moshafs.length
  const riwayas = [...new Set(reciter.moshafs.map((m) => m.rewaya))].join('، ')
  return `<a class="card" href="/reciters/${reciter.slug}/" data-search="${escapeHtml(reciter.name)}" data-letter="${escapeHtml(reciter.letter)}" data-moshafs="${moshafs}" data-riwayas="${[...new Set(reciter.moshafs.map((m) => m.rewayaId))].join(',')}">
    ${mediaHtml(reciter)}
    <span class="card__body">
      <strong>${escapeHtml(reciter.name)}</strong>
      <span class="card__meta">${arabicDigits(moshafs)} ${moshafs === 1 ? 'مصحف' : 'مصاحف'} · ${escapeHtml(riwayas)} · mp3</span>
    </span>
  </a>`
}

function layout({ title, description, path, content, schema = '', active = '', image = '' }) {
  const canonical = `${SITE}${encodeURI(path)}`
  const fullTitle = `${title} | مكتبة التلاوات mp3`
  const ogImage = image || `${SITE}/icon.svg`
  const nav = [
    { href: '/', label: 'القراء', key: 'home' },
    { href: '/riwayat/', label: 'الروايات', key: 'riwayat' },
    { href: '/about/', label: 'عن المكتبة', key: 'about' },
  ].map((item) => (
    `<a href="${item.href}"${item.key === active ? ' class="is-active" aria-current="page"' : ''}>${item.label}</a>`
  )).join('')

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${canonical}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="ar">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#0f4c3a">
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="manifest" href="/manifest.webmanifest">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="التلاوات">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cairo:wght@300;400;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles.css">
  ${schema ? `<script type="application/ld+json">${JSON.stringify(schema)}</script>` : ''}
</head>
<body>
  <header class="site-header">
    <a class="brand" href="/">
      <span class="brand__mark" aria-hidden="true">ت</span>
      <span class="brand__text"><b>مكتبة التلاوات</b><small>قراء القرآن · استماع وتحميل mp3</small></span>
    </a>
    <nav class="site-nav" aria-label="أقسام المكتبة">${nav}</nav>
    <a class="site-main-link" href="${MAIN_SITE}" title="العودة إلى الموقع الرئيسي qurancomplex.ly">
      الموقع الرئيسي <span aria-hidden="true">↗</span>
    </a>
  </header>
  <main>${content}</main>
  <footer class="site-footer">
    <p class="site-footer__note">مكتبة مستقلة في خدمة المسلمين، وليست تابعة لأي جهة. الحقوق للقراء والناشرين. الروابط من مصدر منشور.</p>
    <p class="site-footer__note">عمل تطوعي في خدمة المسلمين، بفضل الله وامتنانه، نسأل الله أن يتقبل منا — تقنية حديثة ووكلاء أذكياء في خدمة الإرث القرآني.</p>
    <p>
      <a href="${MAIN_SITE}">الموقع الرئيسي · قارئ المصحف</a>
      <span>·</span>
      <a href="${SOURCE_SITE}" target="_blank" rel="noopener">مصدر البيانات</a>
      <span>·</span>
      <a href="/about/">عن المكتبة والحقوق</a>
    </p>
  </footer>
  <div class="player" data-player hidden>
    <div class="player__meta">
      <b data-player-title>اختر سورة</b>
      <small data-player-sub></small>
    </div>
    <audio controls preload="none" data-player-audio></audio>
    <button class="player__btn player__rate" type="button" data-player-rate title="سرعة التشغيل" aria-label="سرعة التشغيل">1x</button>
    <button class="player__btn" type="button" data-player-expand title="وضع ملء الشاشة" aria-label="وضع ملء الشاشة">⛶</button>
    <button class="player__close" type="button" data-player-close title="إغلاق المشغل" aria-label="إغلاق المشغل">×</button>
  </div>
  <div class="immersive" data-immersive hidden>
    <div class="immersive__aurora" aria-hidden="true"><span></span><span></span><span></span></div>
    <button class="immersive__close" type="button" data-immersive-close aria-label="خروج من ملء الشاشة">✕</button>
    <div class="immersive__inner">
      <div class="immersive__badge" aria-hidden="true">ت</div>
      <div class="immersive__meta"><b data-immersive-title>تلاوة</b><small data-immersive-sub></small></div>
      <div class="waveform" data-waveform aria-hidden="true">${Array.from({ length: 48 }, (_, i) => `<i style="--h:${(0.22 + Math.abs(Math.sin(i * 1.7)) * 0.78).toFixed(2)};--d:${((i % 12) * 0.08).toFixed(2)}s"></i>`).join('')}</div>
      <div class="immersive__controls">
        <button type="button" data-immersive-prev title="السورة السابقة">⏮</button>
        <button class="immersive__play" type="button" data-immersive-toggle title="تشغيل / إيقاف">⏸</button>
        <button type="button" data-immersive-next title="السورة التالية">⏭</button>
      </div>
      <audio controls preload="none" data-immersive-audio></audio>
    </div>
  </div>
  <script src="/client.js" defer></script>
</body>
</html>`
}

function homePage() {
  const letters = [...new Set(reciters.map((r) => r.letter || 'أخرى'))].sort((a, b) => a.localeCompare(b, 'ar'))
  const lettersHtml = letters.map((letter) => (
    `<button class="letter-btn" type="button" data-letter-filter="${escapeHtml(letter)}">${escapeHtml(letter)}</button>`
  )).join('')

  return layout({
    title: 'مكتبة التلاوات mp3 — قراء القرآن الكريم',
    description: `مكتبة مستقلة تضم ${reciters.length} قارئاً للقرآن الكريم للاستماع والتحميل بصيغة mp3. صفحة لكل قارئ، وكل سورة تشغيل مباشر وتحميل mp3.`,
    path: '/',
    active: 'home',
    content: `<section class="hero">
      <p class="eyebrow">مكتبة مستقلة · استماع وتحميل mp3</p>
      <h1>مكتبة التلاوات mp3</h1>
      <p class="lead">صفحة لكل قارئ، وكل مصحف بروايته، وكل سورة تشغيل فوري وتحميل mp3. الروابط مباشرة من مصدر منشور، ولا نستضيف الملفات.</p>
      <div class="stats">
        <div><b>${arabicDigits(reciters.length)}</b><span>قارئاً</span></div>
        <div><b>${arabicDigits(catalog.stats.moshafs)}</b><span>مصحفاً</span></div>
        <div><b>${arabicDigits(catalog.stats.riwayat)}</b><span>رواية</span></div>
      </div>
    </section>

    <section class="list-tools">
      <label class="search-box">
        <span class="sr-only">ابحث عن قارئ</span>
        <input type="search" placeholder="ابحث عن قارئ بالاسم…" data-search-input data-search-target="#items" aria-label="ابحث عن قارئ" list="reciter-names" autocomplete="off">
        <datalist id="reciter-names">${reciters.map((r) => `<option value="${escapeHtml(r.name)}"></option>`).join('')}</datalist>
      </label>
      <label class="sort-box">
        <span class="sr-only">ترتيب القراء</span>
        <select data-sort aria-label="ترتيب القراء">
          <option value="az">أبجدي</option>
          <option value="moshaf-desc">الأكثر مصاحفاً</option>
        </select>
      </label>
      <span class="count" data-search-count>${arabicDigits(reciters.length)}</span>
      <span class="count-label">قارئ</span>
    </section>

    <nav class="letters" aria-label="تصفية بالحرف">
      <button class="letter-btn is-active" type="button" data-letter-filter="">الكل</button>
      ${lettersHtml}
    </nav>

    <div id="items" class="grid">${reciters.map(reciterCard).join('')}</div>
    <p class="empty" data-empty hidden>لا توجد نتائج مطابقة.</p>

    <section class="section-block">
      <div class="section-head">
        <h2>كيف تعمل المكتبة؟</h2>
        <p>ثلاث خطوات بسيطة للاستماع.</p>
      </div>
      <ol class="steps">
        <li><b>اختر قارئاً:</b> من البطاقات أو بالبحث بالاسم أو الحرف.</li>
        <li><b>افتح صفحته:</b> تجد مصاحفه مرتبة برواياتها.</li>
        <li><b>اضغط على سورة:</b> يبدأ التشغيل مباشرة في المشغل أسفل الصفحة.</li>
        <li><b>ثبّت المكتبة كتطبيق</b> من قائمة المتصفح «إضافة إلى الشاشة الرئيسية» ليستمر التشغيل حتى مع إغلاق الشاشة.</li>
      </ol>
    </section>`,
  })
}

function reciterPage(reciter) {
  const related = reciters
    .filter((other) => other.letter === reciter.letter && other.slug !== reciter.slug)
    .slice(0, 4)
  const riwayas = [...new Set(reciter.moshafs.map((m) => m.rewaya))].join('، ')
  const description = `استمع وحمّل تلاوات القارئ ${reciter.name} بصيغة mp3 سورة بسورة. ${reciter.moshafs.length} ${reciter.moshafs.length === 1 ? 'مصحف' : 'مصاحف'} كاملة${riwayas ? ` برواية ${riwayas}` : ''}، مع تشغيل مباشر وتحميل mp3 لكل سورة.`
  const photo = photoFor(reciter)
  const pageUrl = `${SITE}/reciters/${encodeURI(reciter.slug)}/`
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: reciter.name,
    description,
    url: pageUrl,
    mainEntityOfPage: pageUrl,
    image: photo ? `${SITE}/photos/${photo.file}` : undefined,
    knowsLanguage: 'ar',
    memberOf: {
      '@type': 'Organization',
      name: 'مكتبة التلاوات',
      url: SITE,
    },
  }

  const moshafSections = reciter.moshafs.map((moshaf, index) => {
    const rows = moshaf.surahs.map((number) => {
      const surah = suwar.find((s) => s.id === number)
      const url = surahFileUrl(moshaf, number)
      return `<li class="surah-row" data-src="${escapeHtml(url)}" data-title="سورة ${escapeHtml(surah?.name || '')}" data-sub="${escapeHtml(reciter.name)} · ${escapeHtml(moshaf.name)}">
        <button class="surah-play" type="button" title="تشغيل سورة ${escapeHtml(surah?.name || '')}">▶</button>
        <span class="surah-name"><b>${arabicDigits(number)}</b> · ${escapeHtml(surah?.name || '')}</span>
        <button class="surah-share" type="button" data-share-title="سورة ${escapeHtml(surah?.name || '')}" data-share-sub="${escapeHtml(reciter.name)} · ${escapeHtml(moshaf.name)}" title="مشاركة هذه السورة">⤴</button>
        <a class="surah-dl" href="${escapeHtml(url)}" target="_blank" rel="nofollow noopener" title="تحميل mp3 أو فتح في تبويب">⬇</a>
      </li>`
    }).join('')

    return `<section class="moshaf">
      <header class="moshaf__head">
        <h2>${escapeHtml(moshaf.name)}</h2>
        <span class="moshaf__meta">${escapeHtml(moshaf.rewaya)} · ${arabicDigits(moshaf.surahs.length)} سورة</span>
      </header>
      <details ${index === 0 ? 'open' : ''}>
        <summary>قائمة السور</summary>
        <ol class="surah-list">${rows}</ol>
      </details>
    </section>`
  }).join('')

  return layout({
    title: `القارئ ${reciter.name} — استماع وتحميل mp3`,
    description,
    path: `/reciters/${reciter.slug}/`,
    active: 'home',
    schema,
    image: photo ? `${SITE}/photos/${photo.file}` : '',
    content: `<nav class="breadcrumbs" aria-label="مسار الصفحة">
      <a href="/">القراء</a><span>/</span>
      <span>${escapeHtml(reciter.name)}</span>
    </nav>
    <article class="detail">
      ${mediaHtml(reciter, true)}
      <div class="detail__body">
        <p class="eyebrow">قارئ القرآن الكريم</p>
        <h1>${escapeHtml(reciter.name)}</h1>
        <p class="lead">${escapeHtml(description)}</p>
        <div class="meta-table">
          <div><dt>عدد المصاحف</dt><dd>${arabicDigits(reciter.moshafs.length)}</dd></div>
          <div><dt>الروايات</dt><dd>${escapeHtml(riwayas)}</dd></div>
          <div><dt>الصيغة</dt><dd>mp3</dd></div>
          <div><dt>المصدر</dt><dd><a href="${API_SITE}" target="_blank" rel="nofollow noopener">mp3quran.net</a></dd></div>
        </div>

        ${moshafSections}

        <p class="notice">التشغيل يتم بالبث المباشر من خادم المصدر. إذا لم يعمل رابط، استخدم زر التحميل لفتح الملف في تبويب جديد.</p>

        ${related.length ? `<section class="related">
          <h2>قراء بنفس الحرف</h2>
          <div class="grid">${related.map(reciterCard).join('')}</div>
        </section>` : ''}
      </div>
    </article>`,
  })
}

function riwayatPage() {
  const counts = new Map()
  for (const reciter of reciters) {
    for (const moshaf of reciter.moshafs) {
      counts.set(moshaf.rewayaId, (counts.get(moshaf.rewayaId) || 0) + 1)
    }
  }
  const rows = riwayat
    .filter((r) => counts.has(r.id))
    .sort((a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0))
    .map((r) => `<a class="row-card" href="/?riwaya=${r.id}">
      <span><b>${escapeHtml(r.name)}</b><small>${arabicDigits(counts.get(r.id))} مصحف</small></span>
      <span class="row-card__go">عرض القراء ←</span>
    </a>`).join('')

  return layout({
    title: 'روايات القراءات — تلاوات mp3',
    description: 'قائمة الروايات المتاحة في مكتبة التلاوات mp3 مع عدد المصاحف لكل رواية، للاستماع والتحميل بصيغة mp3.',
    path: '/riwayat/',
    active: 'riwayat',
    content: `<section class="page-head">
      <p class="eyebrow">الروايات</p>
      <h1>روايات القراءات</h1>
      <p class="lead">اختر رواية لتصفية قائمة القراء الذين يسجلون بها.</p>
    </section>
    <div class="row-list">${rows}</div>`,
  })
}

function aboutPage() {
  return layout({
    title: 'عن المكتبة والحقوق',
    description: 'تعريف بمكتبة التلاوات mp3، ومصادر البيانات، وملاحظات الحقوق والاستخدام والتواصل. استماع وتحميل تلاوات القرآن الكريم بصيغة mp3.',
    path: '/about/',
    active: 'about',
    content: `<section class="page-head">
      <p class="eyebrow">عن المكتبة</p>
      <h1>مكتبة مستقلة للاستماع</h1>
      <p class="lead">نجمع صفحات وصفية للقراء ومصاحفهم وروابط الاستماع المباشر، لتسهيل الوصول إلى تلاوات القرآن الكريم.</p>
    </section>
    <section class="prose">
      <h2>ما الذي نقدمه؟</h2>
      <p>صفحة مستقلة لكل قارئ، تعرض مصاحفه مرتبة برواياتها، وقائمة سورها مع تشغيل فوري وبث مباشر. لا نستضيف الملفات الصوتية ولا نعدّلها.</p>
      <h2>من أين تأتي البيانات؟</h2>
      <p>البيانات من واجهة mp3quran.net المنشورة، وروابط التشغيل من خادم المصدر نفسه. نجلب الفهرس ونعرضه بواجهة مستقلة.</p>
      <h2>الحقوق</h2>
      <p>التلاوات حقوق لأصحابها ولجهات الإنتاج والنشر. هذه المكتبة لا تدّعي ملكية أي ملف، وتعرض فقط روابط منشورة. إذا كنت تمثل جهة حقوق وتريد تصحيح رابط أو إزالة مادة، افتح بلاغاً في مستودع المشروع.</p>
      <h2>الموقع الرئيسي</h2>
      <p>هذه المكتبة جزء من منظومة <a href="${MAIN_SITE}">qurancomplex.ly</a>، ومشروعها مستودع مفتوح على GitHub.</p>
    </section>`,
  })
}

function surahName(number) {
  return suwar.find((s) => s.id === number)?.name || ''
}

// ---------- التوليد ----------

await rm(DIST, { recursive: true, force: true })
await mkdir(DIST, { recursive: true })

const pages = [
  { path: 'index.html', html: homePage() },
  { path: 'riwayat/index.html', html: riwayatPage() },
  { path: 'about/index.html', html: aboutPage() },
  ...reciters.map((reciter) => ({
    path: `reciters/${reciter.slug}/index.html`,
    html: reciterPage(reciter),
  })),
]

for (const page of pages) {
  const target = resolve(DIST, page.path)
  await mkdir(resolve(target, '..'), { recursive: true })
  await writeFile(target, page.html, 'utf8')
}

// ملفات ثابتة
await cp(resolve(SRC, 'styles.css'), resolve(DIST, 'styles.css'))
// تحويل جافاسكربت العميل إلى صيغة قديمة متوافقة مع كل متصفحات الجوال
const clientSource = await readFile(resolve(SRC, 'client.js'), 'utf8')
const { code: clientCode } = await transform(clientSource, { target: 'es2017', charset: 'utf8', minify: true })
await writeFile(resolve(DIST, 'client.js'), clientCode, 'utf8')
await cp(resolve(SRC, 'avatar.svg'), resolve(DIST, 'avatar.svg'))
await cp(resolve(SRC, 'manifest.webmanifest'), resolve(DIST, 'manifest.webmanifest'))
await cp(resolve(ROOT, 'catalog', 'index.json'), resolve(DIST, 'catalog.json'))
if (existsSync(resolve(ROOT, 'catalog', 'photos'))) {
  await cp(resolve(ROOT, 'catalog', 'photos'), resolve(DIST, 'photos'), { recursive: true })
}

await writeFile(resolve(DIST, 'icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f4c3a"/><text x="32" y="44" font-size="34" text-anchor="middle" fill="#d4af37" font-family="serif">ت</text></svg>`, 'utf8')

const sitemapUrls = [
  '/',
  '/riwayat/',
  '/about/',
  ...reciters.map((r) => `/reciters/${r.slug}/`),
].map((path) => `  <url><loc>${SITE}${encodeURI(path)}</loc></url>`).join('\n')

await writeFile(resolve(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls}\n</urlset>\n`, 'utf8')
await writeFile(resolve(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`, 'utf8')
await writeFile(resolve(DIST, 'llms.txt'), `# مكتبة التلاوات mp3\n\nمكتبة مستقلة لتلاوات القرآن الكريم بصيغة mp3، جزء من qurancomplex.ly.\n\n- القراء: ${reciters.length}\n- المصاحف: ${catalog.stats.moshafs}\n- الروايات: ${catalog.stats.riwayat}\n- الكتالوج: ${SITE}/catalog.json\n- المصدر: https://mp3quran.net/api/v3\n`, 'utf8')
await writeFile(resolve(DIST, '_headers'), `/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: SAMEORIGIN\n  Referrer-Policy: strict-origin-when-cross-origin\n`, 'utf8')

console.log(`تم بناء ${pages.length} صفحة (${reciters.length} صفحة قارئ) في ${DIST}`)
