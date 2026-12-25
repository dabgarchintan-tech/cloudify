// Only the overall US index uses these bands. Concentrations have their own units.
const aqiBands = [
  {max:50, category:'Good', color:'#22c55e',
    description:'Air pollution poses little risk.',
    guidance:'Enjoy your usual outdoor activities.'},
  {max:100, category:'Moderate', color:'#eab308',
    description:'Air quality is acceptable for most people.',
    guidance:'If unusually sensitive to pollution, consider shorter, gentler outdoor activities.'},
  {max:150, category:'Unhealthy for Sensitive Groups', color:'#f97316',
    description:'Children, older adults and people with heart or lung conditions may be affected.',
    guidance:'Sensitive groups should take more breaks and limit strenuous outdoor activity.'},
  {max:200, category:'Unhealthy', color:'#ef4444',
    description:'Anyone may experience health effects.',
    guidance:'Reduce prolonged or intense outdoor exercise. Sensitive groups should avoid it.'},
  {max:300, category:'Very Unhealthy', color:'#a855f7',
    description:'Health risks are elevated for everyone.',
    guidance:'Avoid strenuous or prolonged outdoor activity. Sensitive groups should exercise indoors in cleaner air.'},
  {max:Infinity, category:'Hazardous', color:'#881337',
    description:'Everyone is at risk of serious health effects.',
    guidance:'Avoid outdoor physical activity. Stay in cleaner indoor air and follow local alerts.'}
]

function classifyAQI(value) {
  if (!Number.isFinite(value) || value < 0 || !Number.isSafeInteger(Math.round(value))) return null
  const index = Math.round(value)
  const band = aqiBands.find(item => index <= item.max)
  return {...band, index, angle:180 * Math.min(index, 500) / 500}
}
