// WMO groups share descriptions and artwork. Night changes only clear skies
// and the partly cloudy symbol. Precipitation always keeps its own theme.
const conditions = new Map()
function register(codes, name, theme, description, symbol = theme) {
  for (const code of codes) conditions.set(code, {name, theme, description, symbol})
}
register([0], 'Clear sky', 'sunny', 'The sky is clear.')
register([1], 'Mainly clear', 'sunny', 'Mostly clear skies with a few clouds.')
register([2], 'Partly cloudy', 'cloudy', 'Clouds cover part of the sky.')
register([3], 'Overcast', 'cloudy', 'A layer of clouds covers the sky.', 'overcast')
register([45,48], 'Fog', 'cloudy', 'Fog may reduce visibility.', 'fog')
register([51,53,55], 'Drizzle', 'rainy', 'Fine droplets of rain are falling.')
register([56,57], 'Freezing drizzle', 'rainy', 'Fine drizzle may freeze on contact.')
register([61,63,65], 'Rain', 'rainy', 'Rain is falling in the area.')
register([66,67], 'Freezing rain', 'rainy', 'Rain may freeze on exposed surfaces.')
register([71,73,75], 'Snowfall', 'snowy', 'Snow is falling in the area.')
register([77], 'Snow grains', 'snowy', 'Small grains of snow are falling.')
register([80,81,82], 'Rain showers', 'rainy', 'Showers may come and go.')
register([85,86], 'Snow showers', 'snowy', 'Snow is falling in bursts.')
register([95], 'Thunderstorm', 'thunderstorm', 'Thunder and lightning are possible.')
register([96,99], 'Thunderstorm with hail', 'thunderstorm', 'Thunderstorms may bring hail.')

function weatherFor(code, isDay) {
  const weather = conditions.get(code)
  if (!weather) return {name:'Unavailable', theme:'', symbol:'unknown', description:'Weather conditions unavailable.'}
  if (isDay === 0 && weather.theme === 'sunny') return {...weather, theme:'night', symbol:'night'}
  if (isDay === 0 && code === 2) return {...weather, symbol:'moonCloud'}
  return weather
}

function compass(degrees) {
  const directions = ['North','Northeast','East','Southeast','South','Southwest','West','Northwest']
  return Number.isFinite(degrees) ? directions[Math.round(degrees / 45) % 8] : '—'
}

function uvRisk(uv) {
  if (!Number.isFinite(uv)) return '—'
  if (uv < 3) return 'Low'
  if (uv < 6) return 'Moderate'
  if (uv < 8) return 'High'
  return uv < 11 ? 'Very high' : 'Extreme'
}

// Local ISO strings from the same response can be matched without browser
// timezone conversions. Consecutive array indexes continue past midnight.
function localHourIndex(hourly, time) {
  return hourly.time?.indexOf(time.slice(0,13) + ':00') ?? -1
}

function localTime(iso, minutes = true) {
  const parts = /T([01]\d|2[0-3]):([0-5]\d)/.exec(iso)
  if (!parts) return ['—','']
  const hour = Number(parts[1])
  return [(hour % 12 || 12) + (minutes ? ':' + parts[2] : ''), hour < 12 ? ' AM' : ' PM']
}
