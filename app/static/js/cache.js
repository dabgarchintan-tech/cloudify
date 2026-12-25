// Keep only Cloudify API entries here. Preferences, history and favorites
// are independent, including when the browser runs out of storage.
const forecastLifetime = 15 * 60 * 1000
const apiCache = (() => {
  const prefix = 'cloudify.api.v1.'
  const day = 24 * 60 * 60 * 1000
  const pending = new Map()
  const memory = new Map()
  const limits = {weather:10, air:10, cities:24}

  function remove(key) {
    try { localStorage.removeItem(key) } catch { /* Storage is optional. */ }
  }

  function parseEntry(raw, key, validate) {
    if (!raw || raw.length > 65536) return null
    try {
      const entry = JSON.parse(raw)
      const age = Date.now() - entry.updatedAt
      if (entry.key === key && Number.isSafeInteger(entry.updatedAt) && age >= 0 &&
          age < day && validate(entry.data)) return entry
    } catch { /* Invalid JSON or response shape. */ }
    return null
  }

  function read(key, privateOnly, validate) {
    if (!privateOnly) {
      try {
        const raw = localStorage.getItem(key)
        if (raw !== null) {
          const entry = parseEntry(raw, key, validate)
          if (entry) return entry
          remove(key)
        }
      } catch { /* Use the session fallback below. */ }
    }
    return parseEntry(memory.get(key), key, validate)
  }

  function prune(type) {
    const keys = Object.keys(localStorage).filter(key => key.startsWith(prefix + type + '.'))
    const entries = []
    for (const key of keys) {
      const entry = parseEntry(localStorage.getItem(key), key, () => true)
      if (entry) entries.push({key, time:entry.updatedAt})
      else remove(key)
    }
    entries.sort((a,b) => b.time - a.time)
    for (const item of entries.slice(limits[type])) remove(item.key)
  }

  function write(type, entry, privateOnly) {
    const raw = JSON.stringify(entry)
    const key = entry.key
    if (raw.length > 65536) return
    if (!privateOnly) {
      try {
        localStorage.setItem(key, raw)
        memory.delete(key)
        prune(type)
        return
      } catch {
        // Never allow an older disk copy to shadow a successful refresh.
        remove(key)
      }
    }
    memory.delete(key)
    memory.set(key, raw)
    if (memory.size > 20) memory.delete(memory.keys().next().value)
  }

  // Individual views can stop waiting without cancelling another subscriber.
  // Allow a replacement selection in the same event turn to reuse the fetch.
  function subscribe(key, signal, start) {
    signal?.throwIfAborted()
    let job = pending.get(key)
    if (!job) {
      job = {controller:new AbortController(), users:0}
      pending.set(key, job)
      job.promise = start(job.controller.signal).finally(() => {
        if (pending.get(key) === job) pending.delete(key)
      })
    }
    job.users++
    return new Promise((resolve,reject) => {
      function abort() {
        reject(signal.reason)
        if (--job.users === 0) setTimeout(() => {
          if (!job.users && pending.get(key) === job) {
            pending.delete(key)
            job.controller.abort()
          }
        }, 0)
      }
      signal?.addEventListener('abort',abort,{once:true})
      job.promise.then(resolve,reject).finally(() => signal?.removeEventListener('abort',abort))
    })
  }

  async function load(type, id, signal, validate, fetchData, {gps=false, force=false} = {}) {
    const key = prefix + type + '.' + (gps ? 'private.' : '') + id
    const saved = read(key, gps, validate)
    const lifetime = type === 'cities' ? day : forecastLifetime
    if (!force && saved && Date.now() - saved.updatedAt < lifetime) return saved
    async function fetchEntry(sharedSignal) {
      try {
        const data = await fetchData(sharedSignal)
        sharedSignal.throwIfAborted()
        if (!validate(data)) throw new Error('Incomplete ' + type + ' response')
        const entry = {key, updatedAt:Date.now(), data}
        write(type, entry, gps)
        return entry
      } catch (error) {
        if (sharedSignal.aborted || !saved || type === 'cities') throw error
        // Never renew the timestamp of a failed refresh.
        return {...saved, outdated:true, error}
      }
    }
    return subscribe(key, signal, async sharedSignal => {
      // On localhost/HTTPS, coordinate cold loads across tabs too. Never
      // expose GPS keys to the origin-wide lock manager.
      if (gps) return fetchEntry(sharedSignal)
      let acquired = false
      try {
        if (!navigator.locks) return fetchEntry(sharedSignal)
        return await navigator.locks.request(key, {signal:sharedSignal}, () => {
          acquired = true
          const latest = read(key, false, validate)
          if (latest && Date.now() - latest.updatedAt < lifetime &&
              (!force || latest.updatedAt > (saved?.updatedAt || 0))) return latest
          return fetchEntry(sharedSignal)
        })
      } catch (error) {
        if (acquired || sharedSignal.aborted) throw error
        return fetchEntry(sharedSignal)
      }
    })
  }
  try { Object.keys(limits).forEach(prune) } catch { /* Storage disabled. */ }
  return {load}
})()

function locationKey(place) {
  return [place.id || '', place.latitude, place.longitude].join(',')
}

function updateTime(timestamp, timeZone) {
  return new Date(timestamp).toLocaleString('en-US', {
    timeZone, month:'short', day:'numeric', hour:'numeric', minute:'2-digit', second:'2-digit'
  })
}
