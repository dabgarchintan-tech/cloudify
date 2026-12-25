const fields = {
  current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m',
  hourly: 'temperature_2m,weather_code,precipitation_probability,visibility,uv_index,is_day,surface_pressure',
  daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,uv_index_max'
}

function validCoordinates(place) {
  return Number.isFinite(place?.latitude) && Math.abs(place.latitude) <= 90 &&
    Number.isFinite(place.longitude) && Math.abs(place.longitude) <= 180
}

async function requestJSON(endpoint, params, signal) {
  if (('latitude' in params || 'longitude' in params) && !validCoordinates(params))
    throw new Error('Invalid coordinates')
  const url = new URL(endpoint)
  url.search = new URLSearchParams(params)
  const timeout = AbortSignal.timeout(15000)
  const response = await fetch(url, {cache:'no-store', credentials:'omit', redirect:'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout})
  if (!response.ok) throw new Error('HTTP ' + response.status)
  const data = await response.json()
  if (!data || data.error) throw new Error('Provider request failed')
  return data
}

async function searchCities(name, countryCode, signal, gps = false) {
  const params = {name:name.trim(), count:6, language:'en'}
  if (!params.name || params.name.length > 128 || /[\x00-\x1f\x7f]/.test(params.name) ||
      (countryCode && !/^[a-z]{2}$/i.test(countryCode))) throw new Error('Invalid location')
  if (countryCode) params.countryCode = countryCode
  const key = (countryCode || '*') + '.' + params.name.toLowerCase()
  const {data} = await apiCache.load('cities', key, signal,
    cities => Array.isArray(cities) && cities.length <= 6 && cities.every(city =>
      validCoordinates(city) && typeof city.name === 'string' && city.name.length > 0),
    async shared => {
      const response = await requestJSON('https://geocoding-api.open-meteo.com/v1/search', params, shared)
      return (response.results || []).slice(0,6)
    }, {gps})
  return data.map(place => ({
    id: place.id, latitude: place.latitude, longitude: place.longitude,
    name: place.name, state: place.admin1 || '', country: place.country || '',
    timezone: place.timezone, countryCode: place.country_code,
    label: [...new Set([place.name, place.admin1, place.country].filter(Boolean))].join(', ')
  }))
}

// Only call from a fresh, user-initiated browser position callback.
async function reversePosition({latitude, longitude}, signal) {
  const result = await requestJSON('https://api.bigdatacloud.net/data/reverse-geocode-client',
    {latitude, longitude, localityLanguage:'en'}, signal)
  const name = result.city || result.locality
  if (!name) throw new Error('No locality returned')
  const state = result.principalSubdivision || ''
  const country = result.countryName || ''
  return {name, state, country, countryCode:result.countryCode,
    label:[...new Set([name,state,country].filter(Boolean))].join(', ')}
}

function validForecast(data) {
  if (!data?.timezone || typeof data.current?.time !== 'string' ||
      !Number.isFinite(Date.parse(data.current.time)) || !Array.isArray(data.hourly?.time) ||
      !Array.isArray(data.daily?.time)) return false
  try { new Intl.DateTimeFormat('en', {timeZone:data.timezone}) } catch { return false }
  return ['hourly','daily'].every(group => fields[group].split(',').every(key =>
    data[group][key] == null || Array.isArray(data[group][key]))) &&
    data.daily.time.every(day => typeof day === 'string' && Number.isFinite(Date.parse(day))) &&
    fields.current.split(',').every(key => data.current[key] == null || Number.isFinite(data.current[key]))
}

async function getForecast(place, signal, force = false) {
  const {latitude, longitude} = place
  return apiCache.load('weather', locationKey(place), signal, validForecast,
    shared => requestJSON('https://api.open-meteo.com/v1/forecast', {
    latitude, longitude, timezone:'auto', forecast_days:7,
    temperature_unit:'celsius', wind_speed_unit:'kmh', ...fields
  }, shared), {gps:place.gps, force})
}
