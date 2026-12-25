const sky = document.querySelector('#sky')
const particles = document.querySelector('#particles')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const smallScreen = matchMedia('(max-width: 760px)')
const motionButton = document.querySelector('#motion')
const photos = new Map()
let activeTheme
let intensity = 0
let effectKey
let fade
let motionEnabled = true
try {
  motionEnabled = localStorage.getItem('cloudify.motion') !== 'off'
} catch {
  // Site storage may be blocked.
}

function canAnimate() {
  return motionEnabled && !reducedMotion.matches
}

// Listen only on mouse desktops. Coalesce pointer events into one update
// and leave the dashboard itself stationary.
const mouseDesktop = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 761px)')
let pointerFrame = 0
let offsetX = 0
let offsetY = 0

function centerPhoto() {
  cancelAnimationFrame(pointerFrame)
  pointerFrame = 0
  sky.style.removeProperty('--pan')
}

function movePhoto(event) {
  if (event.pointerType !== 'mouse') return
  offsetX = (0.5 - event.clientX / innerWidth) * 14
  offsetY = (0.5 - event.clientY / innerHeight) * 10
  if (pointerFrame) return
  pointerFrame = requestAnimationFrame(() => {
    sky.style.setProperty('--pan', 'translate(' + offsetX + 'px,' + offsetY + 'px)')
    pointerFrame = 0
  })
}

function syncParallax() {
  const enabled = canAnimate() && !document.hidden && mouseDesktop.matches && !navigator.maxTouchPoints
  sky.toggleAttribute('data-parallax', enabled)
  if (enabled) {
    window.addEventListener('pointermove', movePhoto, {passive:true})
    document.documentElement.addEventListener('pointerleave', centerPhoto)
  } else {
    window.removeEventListener('pointermove', movePhoto)
    document.documentElement.removeEventListener('pointerleave', centerPhoto)
    centerPhoto()
  }
}
mouseDesktop.addEventListener('change', syncParallax)

// Preload only the requested local photo. Share one promise across repeat
// selections, including while the browser is still decoding the first request.
function loadPhoto(theme) {
  if (!photos.has(theme)) {
    const image = new Image()
    image.alt = ''
    image.className = theme
    image.src = sky.dataset.backgrounds + theme + '.jpg'
    photos.set(theme, image.decode().then(() => image).catch(() => null))
  }
  return photos.get(theme)
}

async function showBackground(theme) {
  const image = theme ? await loadPhoto(theme) : null
  if (theme !== activeTheme) return
  // Keep the previous layer fully opaque. A burst of city changes can queue
  // only the latest choice behind the one transition already on screen.
  if (fade) await fade.finished
  if (theme !== activeTheme || image === sky.lastElementChild) return
  const previous = sky.lastElementChild
  if (image) sky.append(image)
  if (canAnimate() && !document.hidden && (image || previous)) {
    const transition = (image || previous).animate(
      {opacity:image ? [0,1] : [1,0]}, {duration:850, easing:'ease-in-out'})
    fade = transition
    await transition.finished
    fade = null
  }
  previous?.remove()
}

function setTheme(theme, dark = false, precipitation) {
  document.body.toggleAttribute('data-night', dark)
  // Open-Meteo supplies precipitation in mm for its current interval.
  intensity = Number.isFinite(precipitation) && precipitation >= 0
    ? Math.min(1, Math.sqrt(precipitation / 2)) : .55
  if (theme !== activeTheme) {
    activeTheme = theme
    document.body.dataset.theme = theme
    showBackground(theme)
  }
  animateWeather()
}

function animateWeather() {
  const theme = canAnimate() ? activeTheme : ''
  const mobile = smallScreen.matches
  const rain = theme === 'rainy' || theme === 'thunderstorm'
  let count = 0
  if (rain) count = Math.round((14 + intensity * 34) * (mobile ? .5 : 1))
  if (theme === 'snowy') count = mobile ? 15 : 34
  if (theme === 'night') count = mobile ? 10 : 22
  const key = theme + ':' + count
  if (key === effectKey) return
  effectKey = key
  const layer = document.createDocumentFragment()
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('b')
    const depth = Math.random()
    const star = theme === 'night'
    const speed = rain ? 1.45 - .55 * depth - .25 * intensity :
      star ? 4 + depth * 6 : 15 - depth * 8
    dot.style.left = Math.random() * (rain ? 114 : 100) + '%'
    dot.style.animationDuration = speed + 's'
    dot.style.animationDelay = -Math.random() * speed + 's'
    dot.style.setProperty('--size', (rain ? 10 + depth * 18 : 1 + depth * (star ? 1.6 : 4)) + 'px')
    dot.style.opacity = .28 + depth * .58
    if (star) dot.style.top = Math.random() * 66 + '%'
    if (theme === 'snowy') dot.style.setProperty('--drift', (Math.random() * 14 - 7) + 'vw')
    layer.append(dot)
  }
  particles.replaceChildren(layer)
}

function syncMotion() {
  const enabled = canAnimate()
  document.body.toggleAttribute('data-motion-off', !enabled)
  document.body.toggleAttribute('data-paused', document.hidden)
  if (!enabled || document.hidden) fade?.finish()
  syncParallax()
  motionButton.disabled = reducedMotion.matches
  motionButton.setAttribute('aria-pressed', enabled)
  motionButton.title = reducedMotion.matches ? 'Motion reduced by system setting' :
    enabled ? 'Pause weather animations' : 'Play weather animations'
  motionButton.querySelector('path').setAttribute('d',enabled ? 'M8 5v14M16 5v14' : 'M6 4v16l13-8Z')
  animateWeather()
}
motionButton.onclick = () => {
  motionEnabled = !motionEnabled
  try {
    localStorage.setItem('cloudify.motion', motionEnabled ? 'on' : 'off')
  } catch {
    // Keep the choice in memory for this session.
  }
  syncMotion()
}
reducedMotion.addEventListener('change',syncMotion)
smallScreen.addEventListener('change',animateWeather)
document.addEventListener('visibilitychange',syncMotion)
syncMotion()
if (canAnimate() && !document.hidden) {
  document.body.classList.add('startup')
  const endStartup = () => document.body.classList.remove('startup')
  const logo = document.querySelector('h1 img')
  logo.addEventListener('animationend', endStartup, {once:true})
  logo.addEventListener('animationcancel', endStartup, {once:true})
}

// Shared gradients keep the forecast illustrations consistent at all sizes.
sky.insertAdjacentHTML('beforebegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <filter id="heat-haze" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency=".019 .066" numOctaves="1" result="ripples"/>
      <feDisplacementMap in="SourceGraphic" in2="ripples" scale="5" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <radialGradient id="gold" cx=".36" cy=".26" r=".75">
      <stop stop-color="#fff995"/><stop offset=".56" stop-color="#ffcf37"/><stop offset="1" stop-color="#ff930f"/>
    </radialGradient>
    <linearGradient id="cloud" x2=".25" y2="1">
      <stop stop-color="white"/><stop offset=".46" stop-color="#f5fbff"/><stop offset=".85" stop-color="#c3deff"/><stop offset="1" stop-color="#94bae6"/>
    </linearGradient>
  </defs>
</svg>`)

function weatherArtwork(symbol) {
  const sun = `<circle r="24" fill="url(#gold)"/><g stroke="#ffc641" stroke-width="5" stroke-linecap="round">
    ${Array.from({length:12}, (_,i) => '<path transform="rotate('+i*30+')" d="M0 -32v-6"/>').join('')}
  </g>`
  const cloud = '<path fill="url(#cloud)" d="M20 81a16 16 0 1 1 3-32 25 25 0 0 1 48-3 19 19 0 1 1 5 35Z"/>'
  const rain = '<path stroke="#67ceff" stroke-width="6" stroke-linecap="round" d="m31 74-5 11m25-11-5 11m25-11-5 11"/>'
  const symbols = {
    unknown: '<text x="50" y="75" fill="white" text-anchor="middle" font-size="70">?</text>',
    overcast: cloud,
    fog: '<g transform="translate(0 -17)">'+cloud+'</g><path stroke="white" stroke-width="5" d="M12 74h75M24 86h52"/>',
    sunny: '<g transform="translate(50 50) scale(1.16)">'+sun+'</g>',
    cloudy: '<g transform="translate(64 36) scale(.88)">'+sun+'</g>'+cloud,
    rainy: rain,
    thunderstorm: '<path fill="#ffca32" d="M48 56h19L52 75h12L35 99l9-19H33Z"/>',
    snowy: '<path fill="white" d="M26 75h7v7h-7zm20 9h7v7h-7zm20-9h7v7h-7z"/>',
    night: '<path fill="url(#gold)" d="M58 8A42 42 0 1 0 92 64 37 37 0 0 1 58 8"/><path fill="white" d="m77 12 4 12 12 4-12 4-4 12-4-12-12-4 12-4Z"/>'
  }
  symbols.moonCloud = '<g transform="translate(32 0) scale(.62)">'+symbols.night+'</g>'+cloud
  const base = ['rainy','snowy','thunderstorm'].includes(symbol) ? '<g transform="translate(0 -16)">'+cloud+'</g>' : ''
  return base + symbols[symbol]
}

function illustration({symbol, name}) {
  return '<svg class="weather" viewBox="0 0 100 100" role="img" aria-label="'+name+'">'+weatherArtwork(symbol)+'</svg>'
}
