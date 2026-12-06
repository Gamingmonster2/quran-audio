// بحث وتصفية وترتيب القراء + مشغل صوتي مدمج + وضع ملء الشاشة

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => [...document.querySelectorAll(selector)]

const playerBar = $('[data-player]')
const playerAudio = $('[data-player-audio]')
const playerTitle = $('[data-player-title]')
const playerSub = $('[data-player-sub]')
const immersive = $('[data-immersive]')
const immersiveAudio = $('[data-immersive-audio]')
const immersiveTitle = $('[data-immersive-title]')
const immersiveSub = $('[data-immersive-sub]')
const immersiveToggle = $('[data-immersive-toggle]')
const waveform = $('[data-waveform]')

let currentRow = null

function setActiveRow(row) {
  if (currentRow && currentRow !== row) currentRow.classList.remove('is-playing')
  currentRow = row
  if (row) row.classList.add('is-playing')
}

function activeAudio() {
  return immersive && !immersive.hidden && immersiveAudio.getAttribute('src') ? immersiveAudio : playerAudio
}

function currentSrc() {
  return (activeAudio()?.getAttribute('src')) || ''
}

function rowsWithSrc() {
  return $$('.surah-row').filter((row) => row.dataset.src)
}

function stepRow(direction) {
  const rows = rowsWithSrc()
  const index = rows.findIndex((row) => row.dataset.src === currentSrc())
  const next = rows[index + direction]
  return next || null
}

function updateToggle() {
  if (!immersiveToggle) return
  immersiveToggle.textContent = activeAudio()?.paused ? '▶' : '⏸'
  if (waveform) waveform.classList.toggle('paused', Boolean(activeAudio()?.paused))
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.playbackState = activeAudio()?.paused ? 'paused' : 'playing'
    } catch {
      /* تجاهل */
    }
  }
}

// ---------- استمرارية التشغيل مع إغلاق الشاشة ----------
let resumePending = false

/** تشغيل آمن: إذا رفض المتصفح (سياسة التشغيل التلقائي) نعيد المحاولة عند عودة الشاشة */
function attemptPlay(audio) {
  const promise = audio.play()
  if (promise && typeof promise.catch === 'function') {
    promise.catch(() => {
      resumePending = true
    })
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return
  if (!resumePending) return
  resumePending = false
  const audio = activeAudio()
  if (audio && audio.getAttribute('src') && audio.paused) attemptPlay(audio)
})

function setTrack(row, src) {
  if (!playerAudio || !immersiveAudio) return
  const target = immersive && !immersive.hidden ? immersiveAudio : playerAudio
  const other = target === playerAudio ? immersiveAudio : playerAudio
  other.pause()
  other.removeAttribute('src')
  target.src = src
  attemptPlay(target)
  setActiveRow(row)

  const title = row?.dataset.title || 'تلاوة'
  const sub = row?.dataset.sub || ''
  if (playerTitle) playerTitle.textContent = title
  if (playerSub) playerSub.textContent = sub
  if (immersiveTitle) immersiveTitle.textContent = title
  if (immersiveSub) immersiveSub.textContent = sub
  if (playerBar) playerBar.hidden = false
  updateToggle()
  updateMediaSession()
}

function playRow(row) {
  const src = row?.dataset.src
  if (!src) return
  const isCurrent = currentSrc() === src
  const playing = !activeAudio()?.paused
  if (isCurrent && playing) {
    activeAudio().pause()
    return
  }
  setTrack(row, src)
}

// ---------- المشغل المدمج ----------
document.addEventListener('click', (event) => {
  const button = event.target.closest('.surah-play')
  if (button) {
    playRow(button.closest('.surah-row'))
    return
  }
  const share = event.target.closest('.surah-share')
  if (share) {
    shareRow(share)
  }
})

// ---------- مشاركة سورة برابط جاهز ----------
async function shareRow(button) {
  const row = button.closest('.surah-row')
  const title = row?.dataset.title || 'تلاوة'
  const sub = row?.dataset.sub || ''
  const url = `${window.location.origin}${window.location.pathname}`
  const text = `استمع إلى ${title}${sub ? ` — ${sub}` : ''} عبر مكتبة التلاوات: ${url}`
  try {
    if (navigator.share) {
      await navigator.share({ title: 'مكتبة التلاوات mp3', text, url })
      return
    }
  } catch {
    /* ألغى المستخدم المشاركة */
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    button.textContent = '✓'
    window.setTimeout(() => { button.textContent = '⤴' }, 1600)
  } catch {
    /* تجاهل */
  }
}

// ---------- وسائط النظام: تحكم من شاشة القفل واستمرار الصوت ----------
function updateMediaSession() {
  if (!('mediaSession' in navigator)) return
  const title = playerTitle?.textContent || 'تلاوة'
  const artist = playerSub?.textContent || 'مكتبة التلاوات mp3'
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist,
      album: 'مكتبة التلاوات mp3',
      artwork: [{ src: `${window.location.origin}/icon.svg`, sizes: '64x64', type: 'image/svg+xml' }],
    })
  } catch {
    /* تجاهل */
  }
}

if ('mediaSession' in navigator) {
  try {
    navigator.mediaSession.setActionHandler('play', () => {
      const audio = activeAudio()
      if (audio) attemptPlay(audio)
    })
    navigator.mediaSession.setActionHandler('pause', () => { activeAudio()?.pause() })
    navigator.mediaSession.setActionHandler('previoustrack', () => {
      const row = stepRow(-1)
      if (row) setTrack(row, row.dataset.src)
    })
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      const row = stepRow(1)
      if (row) setTrack(row, row.dataset.src)
    })
  } catch {
    /* تجاهل */
  }
}

$('[data-player-close]')?.addEventListener('click', () => {
  if (playerBar) playerBar.hidden = true
  playerAudio?.pause()
  playerAudio?.removeAttribute('src')
  immersiveAudio?.pause()
  immersiveAudio?.removeAttribute('src')
  setActiveRow(null)
  updateToggle()
})

// ---------- وضع ملء الشاشة ----------
function openImmersive() {
  const src = playerAudio?.getAttribute('src')
  if (!src || !immersive) return
  const time = playerAudio.currentTime
  const wasPlaying = !playerAudio.paused
  playerAudio.pause()
  immersiveAudio.src = src
  immersiveAudio.playbackRate = playerAudio.playbackRate || 1
  immersiveAudio.currentTime = time
  if (wasPlaying) attemptPlay(immersiveAudio)
  immersive.hidden = false
  document.body.classList.add('no-scroll')
  updateToggle()
}

function closeImmersive() {
  if (!immersive) return
  const src = immersiveAudio.getAttribute('src')
  const time = immersiveAudio.currentTime
  const wasPlaying = !immersiveAudio.paused
  immersiveAudio.pause()
  immersiveAudio.removeAttribute('src')
  if (src && playerAudio) {
    playerAudio.src = src
    playerAudio.currentTime = time
    if (wasPlaying) attemptPlay(playerAudio)
  }
  immersive.hidden = true
  document.body.classList.remove('no-scroll')
  updateToggle()
}

$('[data-player-expand]')?.addEventListener('click', openImmersive)

// ---------- سرعة التشغيل (مثل تطبيقات التلاوة) ----------
const RATES = [0.75, 0.9, 1, 1.1, 1.25]
let rateIndex = 2
const rateButton = $('[data-player-rate]')

function applyRate() {
  const rate = RATES[rateIndex]
  if (playerAudio) playerAudio.playbackRate = rate
  if (immersiveAudio) immersiveAudio.playbackRate = rate
  if (rateButton) rateButton.textContent = rate === 1 ? '1x' : `${rate}x`
}

rateButton?.addEventListener('click', () => {
  rateIndex = (rateIndex + 1) % RATES.length
  applyRate()
})

$('[data-immersive-close]')?.addEventListener('click', closeImmersive)
$('[data-immersive-toggle]')?.addEventListener('click', () => {
  const audio = activeAudio()
  if (!audio) return
  if (audio.paused) attemptPlay(audio)
  else audio.pause()
})
$('[data-immersive-prev]')?.addEventListener('click', () => {
  const row = stepRow(-1)
  if (row) setTrack(row, row.dataset.src)
})
$('[data-immersive-next]')?.addEventListener('click', () => {
  const row = stepRow(1)
  if (row) setTrack(row, row.dataset.src)
})

for (const audio of [playerAudio, immersiveAudio]) {
  if (!audio) continue
  audio.addEventListener('play', updateToggle)
  audio.addEventListener('pause', updateToggle)
  audio.addEventListener('ended', () => {
    const next = stepRow(1)
    if (next) setTrack(next, next.dataset.src)
    else setActiveRow(null)
  })
}

document.addEventListener('keydown', (event) => {
  if (!immersive || immersive.hidden) return
  if (event.key === 'Escape') closeImmersive()
  if (event.key === ' ' || event.key === 'k') {
    event.preventDefault()
    const audio = activeAudio()
    if (audio?.paused && audio) attemptPlay(audio)
    else audio?.pause()
  }
  if (event.key === 'ArrowRight') {
    const row = stepRow(1)
    if (row) setTrack(row, row.dataset.src)
  }
  if (event.key === 'ArrowLeft') {
    const row = stepRow(-1)
    if (row) setTrack(row, row.dataset.src)
  }
})

// ---------- بحث وتصفية وترتيب البطاقات ----------
const searchInput = $('[data-search-input]')
const searchTarget = (() => {
  const selector = searchInput?.dataset.searchTarget
  if (selector) {
    const element = $(selector)
    if (element) return element
  }
  return $('#items')
})()
const searchCount = $('[data-search-count]')
const emptyState = $('[data-empty]')
const sortSelect = $('[data-sort]')

let activeLetter = ''
let activeRiwaya = new URLSearchParams(window.location.search).get('riwaya') || ''

function sortedCards(cards) {
  const mode = sortSelect?.value || 'az'
  const sorted = [...cards]
  if (mode === 'az') {
    sorted.sort((a, b) => (a.dataset.search || '').localeCompare(b.dataset.search || '', 'ar'))
  } else if (mode === 'moshaf-desc') {
    sorted.sort((a, b) => (Number(b.dataset.moshafs) || 0) - (Number(a.dataset.moshafs) || 0))
  }
  return sorted
}

function applyFilters() {
  if (!searchTarget) return
  const query = (searchInput?.value || '').trim().toLowerCase()
  const cards = sortedCards($$('[data-search]', searchTarget))

  for (const card of cards) searchTarget.appendChild(card)

  let visible = 0
  for (const card of cards) {
    const matchesQuery = !query || (card.dataset.search || '').toLowerCase().includes(query)
    const matchesLetter = !activeLetter || card.dataset.letter === activeLetter
    const matchesRiwaya = !activeRiwaya || (card.dataset.riwayas || '').split(',').includes(activeRiwaya)
    const show = matchesQuery && matchesLetter && matchesRiwaya
    card.hidden = !show
    if (show) visible++
  }
  if (searchCount) searchCount.textContent = String(visible)
  if (emptyState) emptyState.hidden = visible !== 0
}

if (searchInput) searchInput.addEventListener('input', applyFilters)
if (sortSelect) sortSelect.addEventListener('change', applyFilters)

const letterButtons = $$('[data-letter-filter]')
for (const button of letterButtons) {
  button.addEventListener('click', () => {
    activeLetter = button.dataset.letterFilter
    for (const other of letterButtons) other.classList.toggle('is-active', other === button)
    applyFilters()
  })
}

applyFilters()
