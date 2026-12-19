const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36'

export async function http(url, { timeout = 30_000, headers, ...opts } = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { 'User-Agent': userAgent, ...headers },
    signal: AbortSignal.timeout(timeout)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res
}

export const getJson = async (url, opts) => (await http(url, opts)).json()
export const getText = async (url, opts) => (await http(url, opts)).text()
export const getBuffer = async (url, opts) => Buffer.from(await (await http(url, opts)).arrayBuffer())

const tiempoMaximo = 2 * 60_000

export async function subirArchivoMarin(buffer, nombre, mime = 'application/octet-stream') {
  const config = global.api?.marin
  if (!config?.url || !config?.key) throw new Error('Falta configurar global.api.marin en settings.js')

  const form = new FormData()
  form.append('file', new Blob([buffer], { type: mime }), nombre)

  const endpoint = new URL('/api/tools/tourl', config.url)
  endpoint.searchParams.set('apiKey', config.key)

  const res = await fetch(endpoint, {
    method: 'POST',
    body: form,
    headers: { 'User-Agent': userAgent },
    signal: AbortSignal.timeout(tiempoMaximo)
  })

  const json = await res.json().catch(() => ({}))
  const url = json?.result?.files?.[0]?.url || json?.result?.url || json?.url

  if (!res.ok || json?.status === false || !url || !/^https?:\\/\\//i.test(url)) {
    throw new Error(json?.message || json?.creator || `Marin API tourl: HTTP ${res.status}`)
  }

  return { url, temporal: false }
}

async function catbox(buffer, nombre, mime) {
  const form = new FormData()
  form.append('reqtype', 'fileupload')
  form.append('fileToUpload', new Blob([buffer], { type: mime }), nombre)
  const res = await fetch('https://catbox.moe/user/api.php', { method: 'POST', body: form, signal: AbortSignal.timeout(tiempoMaximo) })
  const url = (await res.text()).trim()
  if (!res.ok || !/^https?:\/\//.test(url)) throw new Error(`catbox: ${res.status} ${url.slice(0, 100)}`)
  return url
}

async function uguu(buffer, nombre, mime) {
  const form = new FormData()
  form.append('files[]', new Blob([buffer], { type: mime }), nombre)
  const res = await fetch('https://uguu.se/upload', { method: 'POST', body: form, signal: AbortSignal.timeout(tiempoMaximo) })
  const json = await res.json()
  const url = json?.files?.[0]?.url
  if (!res.ok || !url) throw new Error(`uguu: ${res.status}`)
  return url
}

export async function subirArchivo(buffer, nombre, mime = 'application/octet-stream') {
  try {
    return { url: await catbox(buffer, nombre, mime), temporal: false }
  } catch (e) {
    console.error('❌ subida a catbox falló, probando uguu:', e.message)
    return { url: await uguu(buffer, nombre, mime), temporal: true }
  }
}

export async function traducir(texto, idioma = 'es') {
  if (!texto) return ''
  try {
    const json = await getJson(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${idioma}&dt=t&q=${encodeURIComponent(texto.slice(0, 1800))}`, { timeout: 8_000 })
    return json[0].map(x => x[0]).join('').trim() || texto
  } catch {
    return texto
  }
}

export const hayLolhuman = () => Boolean(global.lolhuman?.key)

async function pedirLolhuman(ruta, params = {}, { archivos, timeout = 60_000 } = {}) {
  if (!hayLolhuman()) throw new Error('falta la key de lolhuman')
  const url = `https://api.lolhuman.xyz/api/${ruta}?${new URLSearchParams({ apikey: global.lolhuman.key, ...params })}`
  let body
  if (archivos) {
    body = new FormData()
    for (const [campo, a] of Object.entries(archivos)) body.append(campo, new Blob([a.buffer], { type: a.mime || 'image/jpeg' }), a.nombre || 'archivo')
  }
  return fetch(url, { method: archivos ? 'POST' : 'GET', body, headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(timeout) })
}

export async function lolhuman(ruta, params, opts) {
  const res = await pedirLolhuman(ruta, params, opts)
  const json = await res.json().catch(() => ({}))
  if (json.status !== 200 || json.result === undefined || json.result === null) throw new Error(`lolhuman ${ruta.split('/')[0]}: ${json.message || `HTTP ${res.status}`}`)
  return json.result
}

export async function lolhumanArchivo(ruta, params, opts) {
  const res = await pedirLolhuman(ruta, params, opts)
  const tipo = res.headers.get('content-type') || ''
  if (!res.ok || /json|html|text/.test(tipo)) throw new Error(`lolhuman ${ruta.split('/')[0]}: HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}