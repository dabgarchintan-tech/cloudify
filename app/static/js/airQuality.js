const pollutants = [
  ['pm2_5','PM2.5','Fine particulate matter','Particles up to 2.5 micrometers across can reach deep into the lungs.'],
  ['pm10','PM10','Coarse particulate matter','PM10 includes coarse dust and smaller particles up to 10 micrometers across.'],
  ['carbon_monoxide','CO','Carbon monoxide','A colorless gas produced when fuel burns incompletely.'],
  ['nitrogen_dioxide','NO₂','Nitrogen dioxide','A gas associated with traffic and fuel combustion.'],
  ['sulphur_dioxide','SO₂','Sulphur dioxide','A gas emitted when fuels containing sulphur burn.'],
  ['ozone','O₃','Ozone','Ground-level ozone forms when pollutants react in sunlight.']
]

// Use the same validity check before replacing cached data and when rendering.
function pollutantReading({current, current_units}, key) {
  const value = current?.[key]
  const unit = current_units?.[key]
  if (!valid(value) || value < 0 || typeof unit !== 'string' || !unit.trim()) return null
  return {value, unit:unit.trim()}
}

function validAir(data) {
  return !!data && (!!classifyAQI(data.current?.us_aqi) ||
    pollutants.some(([key]) => pollutantReading(data, key)))
}

async function getAirQuality(place, signal, force) {
  const {latitude, longitude} = place
  const current = ['us_aqi', ...pollutants.map(([field]) => field)].join(',')
  return apiCache.load('air', locationKey(place), signal, validAir, async shared => {
    const data = await requestJSON('https://air-quality-api.open-meteo.com/v1/air-quality',
      {latitude, longitude, current, timezone:'auto'}, shared)
    if (!validAir(data)) throw new Error('No readings')
    return data
  }, {gps:place.gps, force})
}

const airKey = place => place.latitude + ',' + place.longitude
let displayedRequest
let lastAirKey
let nextAirRefresh = Infinity

// Capture errors immediately, even if the weather request is still pending.
function prepareAirQuality(place, signal, force = false) {
  const controller = new AbortController()
  const combined = AbortSignal.any([controller.signal, signal])
  const result = getAirQuality(place, combined, force).catch(error => ({error}))
  return {key:airKey(place), controller, result}
}

async function displayAirQuality(request) {
  displayedRequest?.controller.abort()
  displayedRequest = request
  nextAirRefresh = Infinity
  const saved = lastAirKey === request.key
  const status = get('#air-status')
  const section = get('#air-data')
  if (!saved) {
    lastAirKey = null
    section.hidden = true
    get('#air-time').textContent = ''
    get('#air-marker').style.transform = 'rotate(0deg)'
  }
  status.textContent = saved ? 'Refreshing air quality…' : 'Loading air quality…'
  section.setAttribute('aria-busy','true')
  const {data, error, updatedAt} = await request.result
  if (displayedRequest !== request || airKey(getSelectedLocation()) !== request.key) return
  section.removeAttribute('aria-busy')
  nextAirRefresh = error ? Date.now() + 60000 : updatedAt + forecastLifetime
  status.classList.toggle('outdated', !!error && (saved || !!data))
  if (data) {
    lastAirKey = request.key
    section.hidden = false
    renderAirQuality(data)
    get('#air-time').append(' · Updated ' + updateTime(updatedAt, getSelectedLocation().timezone))
  }
  if (error) {
    let reason = 'Air quality unavailable. Check your connection or try again later.'
    if (error.name === 'TimeoutError') reason = 'Air quality request timed out.'
    if (error.message === 'HTTP 429') reason = 'Air quality request limit reached. Try again later.'
    if (error.message === 'No readings') reason = 'No air quality readings available.'
    status.textContent = (saved || data ? 'Outdated readings. ' : '') + reason
    return
  }
  status.textContent = ''
}

function drawAirScale() {
  // SVG arc and marker share a center (130,130) and a radius of 100.
  function point(value, radius) {
    const angle = Math.PI * value / 500
    return [130 - radius * Math.cos(angle), 130 - radius * Math.sin(angle)]
  }
  let start = 0
  for (const band of aqiBands) {
    const end = Math.min(500, band.max)
    const path = 'M' + point(start,100) + ' A100 100 0 0 1 ' + point(end,100)
    get('#air-scale').insertAdjacentHTML('beforeend',
      `<path d="${path}" stroke="${band.color}"><title>${band.category}</title></path>`)
    start = end
  }
  for (const value of [0,50,100,150,200,300,500]) {
    const [x,y] = point(value,119)
    get('#air-scale').insertAdjacentHTML('beforeend', `<text x="${x}" y="${y+4}">${value}</text>`)
  }
}

function buildPollutants() {
  const particles = '<circle cx="6" cy="8" r="2"/><circle cx="16" cy="6" r="3"/><circle cx="13" cy="17" r="4"/><circle cx="3" cy="17" r="1"/>'
  const molecule = '<circle cx="5" cy="16" r="3"/><circle cx="19" cy="16" r="3"/><circle cx="12" cy="6" r="4"/><path d="M7 13l3-4m4 0 3 4"/>'
  get('#pollutants').innerHTML = pollutants.map(([key,label,name,tip],i) =>
    `<article class="glass">
      <h3><svg viewBox="0 0 24 24" aria-hidden="true">${i < 2 ? particles : molecule}</svg>${label}
        <button type="button" aria-label="About ${name}" aria-describedby="tip-${key}">i</button>
        <span role="tooltip" id="tip-${key}">${tip}</span>
      </h3>
      <strong><span id="val-${key}"></span> <small id="unit-${key}"></small></strong>
      <p>${name}</p>
    </article>`).join('')
}

function renderAirQuality(data) {
  const {current} = data
  const band = classifyAQI(current.us_aqi)
  get('#air-value').textContent = band ? band.index : '—'
  get('#air-value').classList.toggle('above-scale', band?.index > 999)
  get('#air-category').textContent = band?.category || 'US AQI unavailable'
  get('#air-description').textContent = (band?.index > 500 ? 'Above the 500 scale maximum. ' : '') +
    (band?.description || '')
  get('#air-advice').textContent = band?.guidance || ''
  get('#air').style.setProperty('--band', band?.color || 'transparent')
  const marker = get('#air-marker')
  marker.style.visibility = band ? 'visible' : 'hidden'
  // Force initial geometry before animating from zero on a newly shown gauge.
  marker.getBoundingClientRect()
  marker.style.transform = 'rotate(' + (band?.angle || 0) + 'deg)'
  const time = current.time
  get('#air-time').textContent = localTime(time)[0] === '—' ? 'Time unavailable' :
    time.slice(0,10) + ' · ' + localTime(time).join('') + ' local'
  for (const [key] of pollutants) {
    const reading = pollutantReading(data, key)
    get('#val-' + key).textContent = reading?.value ?? '—'
    get('#unit-' + key).textContent = reading?.unit ?? ''
  }
}

drawAirScale()
buildPollutants()
