// بحث وتصفية القراء + مشغل صوتي واحد عائم

const playerBar = document.querySelector('[data-player]')
const playerAudio = document.querySelector('[data-player-audio]')
const playerTitle = document.querySelector('[data-player-title]')
const playerSub = document.querySelector('[data-player-sub]')
const playerClose = document.querySelector('[data-player-close]')

let currentRow = null

function showPlayer() {
  if (playerBar) playerBar.hidden = false
}

function hidePlayer() {
  if (!playerBar) return
  playerBar.hidden = true
  playerAudio.pause()
  playerAudio.removeAttribute('src')
  setActiveRow(null)
}

if (playerClose) playerClose.addEventListener('click', hidePlayer)

function setActiveRow(row) {
  if (currentRow && currentRow !== row) currentRow.classList.remove('is-playing')
  currentRow = row
  if (row) row.classList.add('is-playing')
}

function playRow(row) {
  const src = row?.dataset.src
  if (!src || !playerAudio) return
  if (currentRow === row && !playerAudio.paused) {
    playerAudio.pause()
    return
  }
  playerAudio.src = src
  playerAudio.play().catch(() => {})
  if (playerTitle) playerTitle.textContent = row.dataset.title || 'تلاوة'
  if (playerSub) playerSub.textContent = row.dataset.sub || ''
  setActiveRow(row)
  showPlayer()
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('.surah-play')
  if (button) {
    playRow(button.closest('.surah-row'))
    return
  }
})

// الانتقال التلقائي للسورة التالية عند انتهاء الحالية
if (playerAudio) {
  playerAudio.addEventListener('ended', () => {
    const rows = [...document.querySelectorAll('.surah-row')]
    const index = rows.findIndex((row) => row.dataset.src === playerAudio.getAttribute('src'))
    const next = rows[index + 1]
    if (next && next.dataset.src) {
      playRow(next)
    } else {
      setActiveRow(null)
    }
  })
}

// ---------- بحث وتصفية البطاقات ----------
const searchInput = document.querySelector('[data-search-input]')
const searchTarget = document.querySelector('[data-search-target]') || document.querySelector('#items')
const searchCount = document.querySelector('[data-search-count]')
const emptyState = document.querySelector('[data-empty]')

let activeLetter = ''

function applyFilters() {
  const query = (searchInput?.value || '').trim().toLowerCase()
  const cards = [...searchTarget.querySelectorAll('[data-search]')]
  let visible = 0
  for (const card of cards) {
    const matchesQuery = !query || (card.dataset.search || '').toLowerCase().includes(query)
    const matchesLetter = !activeLetter || card.dataset.letter === activeLetter
    const show = matchesQuery && matchesLetter
    card.hidden = !show
    if (show) visible++
  }
  if (searchCount) searchCount.textContent = String(visible)
  if (emptyState) emptyState.hidden = visible !== 0
}

if (searchInput) searchInput.addEventListener('input', applyFilters)

// تصفية بالحرف
const letterButtons = document.querySelectorAll('[data-letter-filter]')
for (const button of letterButtons) {
  button.addEventListener('click', () => {
    activeLetter = button.dataset.letterFilter
    for (const other of letterButtons) other.classList.toggle('is-active', other === button)
    applyFilters()
  })
}

// تصفية بالرواية من رابط /?riwaya=
const params = new URLSearchParams(window.location.search)
const riwayaId = params.get('riwaya')
if (riwayaId) {
  const cards = [...(searchTarget?.querySelectorAll('[data-search]') || [])]
  for (const card of cards) {
    const ids = (card.dataset.riwayas || '').split(',').filter(Boolean)
    if (!ids.includes(riwayaId)) card.hidden = true
  }
  if (searchCount && searchTarget) {
    searchCount.textContent = String([...searchTarget.querySelectorAll('[data-search]')].filter((card) => !card.hidden).length)
  }
}

applyFilters()
