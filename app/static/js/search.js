const input = get('input')
const panel = get('#suggestions')
const list = get('#cities')
const star = get('#favorite')
let choices = []
let cursor = -1
let debounce
let lookup

function readCities(key) {
  try {
    const saved = JSON.parse(localStorage.getItem('cloudify.' + key) || '[]')
    return saved.filter(p => p && !p.gps && typeof p.label === 'string' && validCoordinates(p))
  } catch {
    return []
  }
}
function saveCities(key, places) {
  try {
    localStorage.setItem('cloudify.' + key, JSON.stringify(places.filter(p => !p.gps)))
  } catch {
    notify('Browser storage unavailable. Changes will last until reload.')
  }
}
let recent = readCities('recent').slice(0,5)
let favorites = readCities('favorites')
const sameCity = (a,b) => a.id && b.id ? a.id === b.id :
  a.name === b.name && a.state === b.state && a.country === b.country

function rememberCity(place) {
  if (place.gps) return
  recent = [place, ...recent.filter(p => !sameCity(p, place))].slice(0,5)
  saveCities('recent', recent)
}

function updateFavorite() {
  const place = getSelectedLocation()
  star.hidden = !place.name
  const saved = favorites.some(p => sameCity(p, place))
  star.setAttribute('aria-pressed', saved)
  star.title = saved ? 'Remove favorite' : 'Save favorite city'
  star.setAttribute('aria-label', star.title)
}

star.onclick = async () => {
  const current = getSelectedLocation()
  let place = current
  if (favorites.some(p => sameCity(p,current))) {
    favorites = favorites.filter(p => !sameCity(p,current))
  } else {
    // Store only a public city center, never a device fix.
    if (current.gps) {
      star.disabled = true
      try {
        const results = await searchCities(current.name, current.countryCode, undefined, true)
        if (current !== getSelectedLocation()) return
        const matches = results.filter(p => sameCity(p,current))
        if (matches.length !== 1) return notify('Select the city in search to save its public center.')
        place = matches[0]
      } catch {
        return notify('Unable to find the city center. Try searching for it.')
      } finally {
        star.disabled = false
      }
    }
    favorites.unshift(place)
    notify('Saved to favorites. Open search to switch cities.')
  }
  saveCities('favorites', favorites)
  updateFavorite()
}

function closeSearch() {
  clearTimeout(debounce)
  lookup?.abort()
  panel.hidden = true
  input.setAttribute('aria-expanded','false')
  input.removeAttribute('aria-activedescendant')
  cursor = -1
  choices = []
}

function showOptions(places, status, saved = false) {
  choices = places
  cursor = -1
  input.removeAttribute('aria-activedescendant')
  list.replaceChildren()
  get('#search-status').textContent = status
  get('#clear-history').hidden = !saved || !recent.length
  places.forEach((place,i) => {
    const row = document.createElement('div')
    row.id = 'city-' + i
    row.setAttribute('role','option')
    row.setAttribute('aria-selected','false')
    const prefix = saved ? (i < favorites.length ? '★  ' : '↺  ') : ''
    row.textContent = prefix + place.label
    row.onclick = () => selectCity(place)
    list.append(row)
  })
  panel.hidden = false
  panel.scrollTop = 0
  input.setAttribute('aria-expanded','true')
}

function showSaved() {
  const others = recent.filter(p => !favorites.some(f => sameCity(f,p)))
  const places = [...favorites, ...others]
  if (!places.length) return closeSearch()
  showOptions(places, [favorites.length && 'Favorites', others.length && 'Recent searches'].filter(Boolean).join(' · '), true)
}

function selectCity(place) {
  closeSearch()
  input.value = ''
  input.blur()
  loadWeather(() => place)
}

async function search(query, submit = false) {
  lookup = new AbortController()
  const {signal} = lookup
  showOptions([], 'Searching…')
  try {
    const places = await searchCities(query, null, signal)
    if (signal.aborted || query !== input.value.trim()) return
    if (submit && places.length) return selectCity(places[0])
    showOptions(places, places.length ? 'Cities' : 'No cities found')
  } catch {
    if (!signal.aborted) showOptions([], 'Search unavailable. Check your connection and try again.')
  }
}

input.oninput = () => {
  closeSearch()
  const query = input.value.trim()
  if (!query) return showSaved()
  if (query.length < 3) return
  debounce = setTimeout(() => search(query),350)
}
input.onfocus = input.oninput
input.onclick = () => { if (!input.value && panel.hidden) showSaved() }
input.onkeydown = event => {
  if (event.isComposing) return
  if (event.key === 'Enter' && cursor >= 0) {
    event.preventDefault()
    return selectCity(choices[cursor])
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    return closeSearch()
  }
  if (!['ArrowDown','ArrowUp'].includes(event.key)) return
  event.preventDefault()
  if (panel.hidden) input.oninput()
  if (!choices.length) return
  const down = event.key === 'ArrowDown'
  if (cursor < 0) cursor = down ? 0 : choices.length - 1
  else cursor = (cursor + (down ? 1 : -1) + choices.length) % choices.length
  Array.from(list.children).forEach((row,i) => row.setAttribute('aria-selected', i === cursor))
  const row = list.children[cursor]
  input.setAttribute('aria-activedescendant', row.id)
  row.scrollIntoView({block:'nearest'})
}
get('form').onsubmit = event => {
  event.preventDefault()
  const query = input.value.trim()
  if (cursor >= 0) return selectCity(choices[cursor])
  if (query.length < 3) return notify('Enter at least three characters.')
  if (choices.length) return selectCity(choices[0])
  closeSearch()
  search(query,true)
}
get('#clear-history').onclick = () => {
  recent = []
  saveCities('recent', recent)
  input.focus()
  showSaved()
}
document.addEventListener('pointerdown', event => {
  if (!get('form').contains(event.target)) closeSearch()
})
document.addEventListener('focusin', event => {
  if (!get('form').contains(event.target)) closeSearch()
})

startDashboard()
