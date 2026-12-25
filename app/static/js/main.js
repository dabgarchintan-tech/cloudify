const paths = {
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6',
  locate:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  calendar:'M5 5h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 2v6m10-6v6M3 11h18',
  sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6', down:'m6 9 6 6 6-6',
  drop:'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z',
  wind:'M2 8h9a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M3 16h9a3 3 0 1 1-3 3',
  eye:'M1 12Q12-4 23 12 12 28 1 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  gauge:'M3 19a10 10 0 1 1 18 0ZM12 14l5-6M5 12h1m2-5 1 1m3-3v1m6 6h1',
  rise:'M2 17h20M5 21h14M7 17a5 5 0 0 1 10 0M12 9V2m-3 3 3-3 3 3M3 10l2 2m14 0 2-2',
  set:'M2 17h20M5 21h14M7 17a5 5 0 0 1 10 0M12 2v7m-3-3 3 3 3-3M3 10l2 2m14 0 2-2',
  rain:'M5 15a5 5 0 0 1 1-10 7 7 0 0 1 13 3 4 4 0 0 1 0 8M9 14l-1 4m6-4-2 7m5-3-1 4'
}
const get = selector => document.querySelector(selector)
function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
}
document.querySelectorAll('[data-icon]').forEach(node => node.innerHTML = icon(node.dataset.icon))

// Public read-only snapshot for weather and future air-quality consumers.
let selectedLocation
function getSelectedLocation() { return selectedLocation }
let stale = false
let weatherUpdatedAt
let forecast
let fahrenheit = false
const hours = get('#hours')
const valid = Number.isFinite
const temp = n => valid(n) ? Math.round(fahrenheit ? n * 1.8 + 32 : n) + '°' : '—'

// Only the decorative overlay counts. The actual text always contains the
// final API reading, including during rapid changes or a unit switch.
let counting
let previousReading
let previousUnit
function stopCount() {
  if (!counting) return
  cancelAnimationFrame(counting.frame)
  counting.element.removeAttribute('data-count')
  counting.element.style.removeProperty('--count-fit')
  counting = null
}
function updateCount(element, reading, unit) {
  const from = previousReading
  const to = parseInt(reading, 10)
  const sameUnit = previousUnit === unit
  previousReading = to
  previousUnit = unit
  if (counting?.element === element) return
  stopCount()
  if (!sameUnit || !valid(from) || !valid(to) || from === to || !canAnimate() || document.hidden) return
  const start = performance.now()
  counting = {element}
  function step(now) {
    const progress = Math.max(0, (now - start) / 520)
    if (progress >= 1) return stopCount()
    const text = Math.round(to + (from - to) * (1 - progress) ** 3) + '°'
    if (element.dataset.count !== text) {
      element.dataset.count = text
      // Fit the outgoing digits in the final reading's space on small screens.
      element.style.setProperty('--count-fit', Math.min(1, reading.length / text.length))
    }
    counting.frame = requestAnimationFrame(step)
  }
  step(start)
}
document.addEventListener('visibilitychange', stopCount)
motionButton.addEventListener('click', stopCount)
reducedMotion.addEventListener('change', stopCount)

// Preserve DOM nodes and scroll positions when a refresh has no visible changes.
const lastMarkup = new WeakMap()
function setMarkup(element, html) {
  if (lastMarkup.get(element) === html) return
  element.innerHTML = html
  lastMarkup.set(element, html)
}
function setText(selector, text) {
  const element = get(selector)
  if (element.textContent !== text) element.textContent = text
}

function updateClock() {
  if (!forecast) return
  const now = new Date()
  const timeZone = forecast.timezone
  const date = now.toLocaleDateString('en-US', {timeZone, weekday:'long', month:'long', day:'numeric'})
  const clock = now.toLocaleTimeString('en-US', {timeZone, hour:'numeric', minute:'2-digit'})
  setText('time', date + '  •  ' + clock)
  get('time').dateTime = now.toISOString()
}

function updateTheme() {
  const preview = get('select').value
  const current = forecast?.current || {}
  const {theme} = weatherFor(current.weather_code, current.is_day)
  if (preview === 'auto') setTheme(theme, current.is_day === 0 && theme !== 'night', current.precipitation)
  else setTheme(preview)
}

// A cached forecast may cross an hour or midnight before its 15 minutes expire.
// Move the forecast windows forward without changing the model timestamp.
let visibleHour
function cityHour() {
  return new Date().toLocaleString('sv-SE', {
    timeZone:forecast.timezone, year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', hourCycle:'h23'
  }).slice(0,13).replace(' ', 'T') + ':00'
}

function updateWeather() {
  if (!forecast) return
  const {current, hourly, daily:calendar} = forecast
  visibleHour = cityHour()
  const index = localHourIndex(hourly, visibleHour)
  const offset = calendar.time.findIndex(date => date >= visibleHour.slice(0,10))
  const daily = offset === 0 ? calendar : Object.fromEntries(
    Object.entries(calendar).filter(([,values]) => Array.isArray(values))
      .map(([key,values]) => [key, offset < 0 ? [] : values.slice(offset)]))
  const weather = weatherFor(current.weather_code, current.is_day)
  updateClock()
  updateTheme()
  renderLocation()
  const stamp = current.time
  get('#observation').classList.toggle('outdated', stale)
  setText('#observation', (stale ? 'Outdated · Open-Meteo' : 'Open-Meteo') +
    ' · ' + stamp.slice(0,10) + ' ' + localTime(stamp).join('') + ' local')
  setText('#updated', 'Updated ' + updateTime(weatherUpdatedAt, selectedLocation.timezone))
  const reading = temp(current.temperature_2m)
  const unit = reading === '—' ? '' : fahrenheit ? 'F' : 'C'
  setMarkup(get('#hero'), `<div><strong aria-label="${reading}${unit}" class="${reading.length > 3 ? 'long' : ''}"><span>${reading}</span><small>${unit}</small></strong>
    <h3>${weather.name}</h3></div>${illustration(weather)}`)
  updateCount(get('#hero strong span'), reading, unit)
  setMarkup(get('#details'), `Feels like ${temp(current.apparent_temperature)}
    <span>↑ ${temp(daily.temperature_2m_max?.[0])}</span> ↓ ${temp(daily.temperature_2m_min?.[0])}`)
  setText('#summary', weather.description)
  renderHighlights(current, hourly, daily, index)
  renderHours(hourly, index)
  renderWeek(daily)
}

function renderHighlights(current, hourly, daily, index) {
  const humidity = current.relative_humidity_2m
  const meters = hourly.visibility?.[index]
  const km = valid(meters) ? Math.round(meters / 100) / 10 : null
  const uv = hourly.uv_index?.[index]
  const chance = hourly.precipitation_probability?.[index]
  const metrics = [
    ['drop','Humidity',humidity,'%',humidity > 70 ? 'High' : humidity < 30 ? 'Low' : 'Moderate'],
    ['wind','Wind speed',current.wind_speed_10m,' km/h',compass(current.wind_direction_10m)],
    ['eye','Visibility',km,' km',km >= 10 ? 'Excellent' : 'Reduced'],
    ['sun','UV index',uv,'',uvRisk(uv)],
    ['gauge','Pressure',Math.round(current.surface_pressure ?? NaN),' hPa','Surface pressure'],
    ['rise','Sunrise',...localTime(daily.sunrise?.[0]),'Local time'],
    ['set','Sunset',...localTime(daily.sunset?.[0]),'Local time'],
    ['rain','Precipitation',chance,'%','Hourly chance']
  ]
  setMarkup(get('#metrics'), metrics.map(([symbol,title,value,unit,hint]) => {
    const available = valid(value) || (['rise','set'].includes(symbol) && value !== '—')
    return `<article class="glass ${symbol}"><h3>${icon(symbol)}${title}</h3>
      <strong>${available ? value : '—'}<small>${available ? unit : ''}</small></strong>
      <p>${available ? hint : 'Unavailable'}</p></article>`
  }).join(''))
}

const duration = get('#duration')
const [previousHours, nextHours] = document.querySelectorAll('.hourly .arrows button')
const dateLabel = new Intl.DateTimeFormat('en-US', {
  weekday:'short', month:'short', day:'numeric', timeZone:'UTC'
})

function updateHourArrows() {
  const remaining = hours.scrollWidth - hours.clientWidth - hours.scrollLeft
  previousHours.disabled = hours.scrollLeft <= 1
  nextHours.disabled = remaining <= 1
}

// Each distinct SVG drawing is defined once, even in the full seven-day view.
function hourlyIcon({symbol, name}) {
  const id = 'hour-' + symbol
  if (!document.getElementById(id)) {
    get('#hour-symbols').insertAdjacentHTML('beforeend', `<g id="${id}">${weatherArtwork(symbol)}</g>`)
  }
  return `<svg class="weather" viewBox="0 0 100 100" role="img" aria-label="${name}"><use href="#${id}"/></svg>`
}

function renderHours(hourly, start) {
  const times = hourly.time || []
  const choice = duration.querySelector('[aria-pressed=true]').dataset.hours
  const limit = choice === 'all' ? times.length : Number(choice)
  const currentHour = visibleHour
  const lastDay = forecast.daily?.time?.[6]
  const rows = []
  let previousDate = currentHour.slice(0,10)
  // Keep the original array indices aligned with all the measurement fields.
  // Open-Meteo's timestamps already represent local wall time for this city.
  for (let index = Math.max(0,start); index < times.length && rows.length < limit; index++) {
    const time = times[index]
    if (typeof time !== 'string' || time < currentHour || !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):00$/.test(time)) continue
    const date = time.slice(0,10)
    if (lastDay && date > lastDay) break
    if (!valid(Date.parse(date))) continue
    let divider = ''
    if (date !== previousDate) {
      // Format the calendar date alone so the browser's timezone cannot shift it.
      const day = dateLabel.format(new Date(date))
      divider = `<span class="day-divider">${day.replace(', ', '<br>')}</span>`
      previousDate = date
    }
    const label = index === start ? 'Now' : localTime(time, false).join('')
    const weather = weatherFor(hourly.weather_code?.[index], hourly.is_day?.[index])
    const probability = hourly.precipitation_probability?.[index]
    const chance = valid(probability) && probability >= 0 && probability <= 100 ? probability + '%' : '—'
    rows.push(`<li class="${divider ? 'new-day' : ''}" title="${date} · ${time.slice(11)}">
      ${divider}${label}${hourlyIcon(weather)}<strong>${temp(hourly.temperature_2m?.[index])}</strong>
      <small aria-label="${chance} chance of precipitation">${icon('drop')}${chance}</small></li>`)
  }
  setMarkup(hours, rows.join(''))
  const short = choice === 'all' ? lastDay && previousDate < lastDay : rows.length < limit
  setText('#hour-status', !rows.length ? 'Hourly forecast unavailable' :
    short || start < 0 ? 'Showing available forecast hours only.' : '')
  updateHourArrows()
}

duration.onclick = event => {
  const button = event.target.closest('button')
  if (!button || button.getAttribute('aria-pressed') === 'true') return
  duration.querySelector('[aria-pressed=true]').setAttribute('aria-pressed','false')
  button.setAttribute('aria-pressed','true')
  if (!forecast) return
  const hourly = forecast.hourly || {}
  hours.scrollTo({left:0, behavior:'instant'})
  renderHours(hourly, localHourIndex(hourly, visibleHour))
}

hours.addEventListener('scroll', updateHourArrows, {passive:true})
new ResizeObserver(updateHourArrows).observe(hours)

function renderWeek(daily) {
  const lows = daily.temperature_2m_min || []
  const highs = daily.temperature_2m_max || []
  const min = Math.min(...lows.filter(valid))
  const max = Math.max(...highs.filter(valid))
  setMarkup(get('#week'), daily.time?.slice(0,7).map((date,i) => {
    const weather = weatherFor(daily.weather_code?.[i], 1)
    const day = i ? new Date(date).toLocaleDateString('en-US', {weekday:'long', timeZone:'UTC'}) : 'Today'
    const low = lows[i]
    const high = highs[i]
    let bar = ''
    if (valid(low) && valid(high)) {
      const left = max === min ? 50 : 100 * (low-min) / (max-min)
      const width = max === min ? 0 : 100 * (high-low) / (max-min)
      bar = `<b style="left:${left}%;width:${width}%;min-width:2px"></b>`
    }
    return `<li><strong>${day}</strong>${illustration(weather)}<span>${weather.name}</span>
      ${temp(low)}<div class="track">${bar}</div><strong>${temp(high)}</strong></li>`
  }).join('') || 'Weekly forecast unavailable')
}

get('select').onchange = updateTheme
document.querySelectorAll('.units button').forEach((button,i) => {
  button.onclick = () => {
    if (fahrenheit === (i === 1)) return
    fahrenheit = i === 1
    get('.units [aria-pressed=true]').setAttribute('aria-pressed','false')
    button.setAttribute('aria-pressed','true')
    updateWeather()
  }
})
previousHours.onclick = () => hours.scrollBy({left:-hours.clientWidth * .75})
nextHours.onclick = () => hours.scrollBy({left:hours.clientWidth * .75})

let timer
function notify(message) {
  clearTimeout(timer)
  get('#message').textContent = message
  timer = setTimeout(() => get('#message').textContent = '',5000)
}

let activeRequest
let nextRefresh = 0
let positionSequence = 0
const refreshButton = get('#refresh')
const cooldownKey = 'cloudify.refreshUntil'
let cooldownUntil = 0
let countdown

function readCooldown() {
  try {
    const until = Number(localStorage.getItem(cooldownKey))
    if (until > Date.now() && until <= Date.now() + 60000) cooldownUntil = until
  } catch { /* Keep the in-page cooldown. */ }
}

function refreshControl() {
  clearTimeout(countdown)
  const seconds = Math.ceil((cooldownUntil - Date.now()) / 1000)
  refreshButton.disabled = !!activeRequest || seconds > 0
  setText('#refresh span', seconds > 0 ? 'Refresh in ' + seconds + 's' : 'Refresh Weather')
  if (seconds > 0) countdown = setTimeout(refreshControl, 1000)
}

readCooldown()
window.addEventListener('storage', event => {
  if (event.key === cooldownKey) {
    readCooldown()
    refreshControl()
  }
})
refreshButton.onclick = () => {
  readCooldown()
  if (activeRequest || Date.now() < cooldownUntil) return
  cooldownUntil = Date.now() + 60000
  try { localStorage.setItem(cooldownKey, String(cooldownUntil)) } catch { /* In-page only. */ }
  if (selectedLocation) loadWeather(() => selectedLocation, 'manual')
  else startDashboard()
}

function renderLocation() {
  const place = selectedLocation
  setText('#city', place.label)
  const notes = []
  if (place.accuracy > 1000) notes.push('Approximate position (±' + Math.ceil(place.accuracy / 1000) + ' km).')
  if (place.gps && !place.name) notes.push(place.pending ?
    'Looking up the locality…' : 'Locality unavailable. Weather uses your device coordinates.')
  setText('#accuracy', notes.join(' '))
  updateFavorite()
}

// Publish a location only when its forecast has succeeded.
function publishLocation(place, timezone) {
  selectedLocation = Object.freeze({...place, timezone})
  window.dispatchEvent(new CustomEvent('cloudify:location', {detail:selectedLocation}))
}

function devicePosition(signal) {
  return new Promise((resolve, reject) => {
    const errors = ['Location unavailable.', 'Location permission denied.',
      'Your position is unavailable.', 'Location request timed out.']
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (signal.aborted) return
      const place = {
        gps:true, positionId:++positionSequence, pending:true,
        name:'', state:'', country:'', label:'Device coordinates',
        latitude:coords.latitude, longitude:coords.longitude, accuracy:coords.accuracy
      }
      // Start both requests independently. Only this exact selection may
      // receive the delayed locality, even when two GPS clicks overlap.
      reversePosition(coords, signal).catch(() => null).then(locality => {
        if (signal.aborted) return
        Object.assign(place, locality, {pending:false})
        if (selectedLocation?.positionId === place.positionId) {
          publishLocation(place, forecast.timezone)
          renderLocation()
        }
      })
      resolve(place)
    }, error => reject({locationError:errors[error.code] || errors[0]}),
    {timeout:12000, maximumAge:0, enableHighAccuracy:true})
  })
}

async function loadWeather(resolvePlace, source = 'search') {
  const manual = source === 'manual'
  const refresh = source === 'refresh' || manual
  activeRequest?.abort()
  activeRequest = new AbortController()
  refreshControl()
  const {signal} = activeRequest
  let pendingAir
  get('main').setAttribute('aria-busy','true')
  if (!forecast) {
    get('main').classList.add('loading')
    get('#city').textContent = 'Loading weather…'
    if (!get('#metrics').children.length) {
      get('#metrics').innerHTML = '<article class="glass skeleton" aria-hidden="true"></article>'.repeat(8)
    }
  }
  if (!refresh) notify(source === 'gps' ? 'Locating your device…' : 'Loading weather…')
  try {
    const place = await resolvePlace(signal)
    if (signal.aborted) return
    if (!place) {
      if (!forecast) get('#city').textContent = 'City unavailable'
      notify('City not found. Try another name or select a suggestion.')
      return
    }
    // Fetch in parallel, but commit a new city's air readings only after
    // weather confirms the selection. A refresh already has a confirmed city.
    pendingAir = prepareAirQuality(place, signal, manual)
    if (refresh) displayAirQuality(pendingAir)
    const entry = await getForecast(place, signal, manual)
    if (signal.aborted) return
    const result = entry.data
    forecast = result
    weatherUpdatedAt = entry.updatedAt
    stale = !!entry.outdated
    if (!refresh || result.timezone !== selectedLocation.timezone) {
      publishLocation(refresh ? selectedLocation : place, result.timezone)
    }
    if (!refresh) displayAirQuality(pendingAir)
    pendingAir = null
    nextRefresh = stale ? Date.now() + 60000 : weatherUpdatedAt + forecastLifetime
    if (!refresh) {
      hours.scrollTo({left:0, behavior:'instant'})
      get('select').value = 'auto'
    }
    updateWeather()
    if (!refresh) {
      if (canAnimate() && !document.hidden) get('main').classList.add('arrive')
      notify('')
    }
    if (stale) notify('Weather update failed. Showing outdated data.')
    else if (manual) notify('Weather updated.')
    if (source === 'search') rememberCity(selectedLocation)
  } catch (error) {
    if (signal.aborted) return
    // A failed selection will never display its air readings. Refreshes
    // still belong to the visible location and can finish independently.
    if (!refresh) pendingAir?.controller.abort()
    const message = error.locationError ? error.locationError + ' Search for a city.' :
      'Could not load weather. Check your connection and try again.'
    if (!forecast) {
      get('#city').textContent = 'Weather unavailable'
      get('#air-status').textContent = 'Select a location to load air quality.'
    }
    if (refresh) {
      nextRefresh = Date.now() + 60000
      stale = true
      updateWeather()
    }
    notify(message)
  } finally {
    if (!signal.aborted) {
      get('main').classList.remove('loading')
      if (!forecast) get('#metrics').replaceChildren()
      activeRequest = null
      refreshControl()
      get('main').removeAttribute('aria-busy')
    }
  }
}

function finishArrival(event) {
  if (event.animationName === 'arrival' && event.target === get('#air')) {
    get('main').classList.remove('arrive')
  }
}
get('#air').addEventListener('animationend', finishArrival)
get('#air').addEventListener('animationcancel', finishArrival)

get('#location').onclick = () => {
  closeSearch()
  if (!navigator.geolocation) return notify('Location unavailable. Search for a city.')
  loadWeather(devicePosition, 'gps')
}

function startDashboard() {
  loadWeather(async signal => {
    const places = await searchCities('Kadi', 'IN', signal)
    return places.find(place => place.name === 'Kadi' && place.state === 'Gujarat')
  }, 'default')
}
function tick() {
  updateClock()
  if (forecast && visibleHour !== cityHour()) updateWeather()
  if (forecast && !activeRequest && Date.now() >= Math.min(nextRefresh, nextAirRefresh)) {
    loadWeather(() => selectedLocation, 'refresh')
  }
}
setInterval(tick, 15000)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick()
})
