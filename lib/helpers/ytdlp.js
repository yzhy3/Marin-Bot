import fs from 'fs'
import os from 'os'
import path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'
import youtubedl from 'youtube-dl-exec'
import { mensajeCobro, mensajeSinDiamantes } from '../economia.js'
import { descargando, mensajeDescargando } from '../simple.js'

const run = promisify(execFile)

const maxMb = 100

// 🔑 Ruta absoluta al archivo de cookies
const COOKIES_PATH = '/home/container/cookies.txt'

// Verifica que exista al arrancar (solo aviso, no rompe)
if (!fs.existsSync(COOKIES_PATH)) {
  console.warn(`⚠️  No se encontró ${COOKIES_PATH} — YouTube podría pedir verificación anti-bot.`)
}

// Wrapper: convierte flags en objeto → argumentos CLI correctos
const ytdlp = async (url, flags = {}, opciones = {}) => {
  const { timeout, maxBuffer, windowsHide, ...restoOpciones } = opciones
  
  // Limpiar flags undefined/null/false
  const flagsLimpios = {}
  for (const [k, v] of Object.entries(flags)) {
    if (v !== undefined && v !== null && v !== false) flagsLimpios[k] = v
  }
  
  // 🔑 Inyectar cookies siempre (si el archivo existe)
  if (fs.existsSync(COOKIES_PATH) && flagsLimpios.cookies === undefined) {
    flagsLimpios.cookies = COOKIES_PATH
  }

  // 🔑 Forzar runtime JS usando la ruta absoluta del Node actual
  if (flagsLimpios.jsRuntimes === undefined) {
    flagsLimpios.jsRuntimes = `node:${process.execPath}`
  }

  try {
    return await youtubedl.exec(url, flagsLimpios, restoOpciones)
  } catch (err) {
    console.error("🔍 DETALLE DEL ERROR YTDLP:", err)
    throw err
  }
}

const campos = 'filepath,title,description,uploader,uploader_id,duration,view_count,like_count,comment_count,repost_count,thumbnail,playlist_index'

export const avisoPrivado = red =>
  `_Ese video es privado o ${red} pide iniciar sesión para verlo, así que no lo puedo descargar._ 🔒`

export async function contenido(url, { maximo = 10 } = {}) {
  try {
    const { stdout } = await ytdlp(url, {
      dumpJson: true,
      noWarnings: true,
      ignoreNoFormatsError: true,
      playlistItems: `1:${maximo}`
    }, { timeout: 2 * 60_000, windowsHide: true })
    
    const info = JSON.parse(stdout)
    return (info.entries || [info]).map((e, i) => ({
      indice: e.playlist_index ?? i + 1,
      video: (e.formats || []).length > 0,
      foto: e.thumbnail || e.thumbnails?.at(-1)?.url
    }))
  } catch (e) {
    if (e.code === 'ENOENT') throw new Error('yt-dlp no está instalado o no se pudo ejecutar')
    const error = new Error(e.stderr?.trim().split(/\r?\n/).pop() || e.message)
    error.privado = /logged-in|--cookies|login required|log in|private|empty media response/i.test(error.message)
    throw error
  }
}

export async function resultados(url, { maximo = 5 } = {}) {
  const { stdout } = await ytdlp(url, {
    dumpJson: true,
    noWarnings: true,
    ignoreNoFormatsError: true,
    playlistItems: `1:${maximo}`
  }, { timeout: 2 * 60_000, windowsHide: true })
  
  const info = JSON.parse(stdout)
  return (info.entries || [info]).filter(Boolean).map(e => ({
    url: e.webpage_url || e.url,
    titulo: e.title,
    duracion: e.duration,
    formatos: (e.formats || []).map(f => f.format_id)
  }))
}

export async function publicacion(url, { maximo = 10 } = {}) {
  const elementos = await contenido(url, { maximo })

  const videos = new Map()
  if (elementos.some(e => e.video)) {
    const varios = elementos.length > 1
    const archivos = await descargar(url, 'video', { varios, saltarFotos: elementos.some(e => !e.video) })
    archivos.forEach(({ buffer, info }, i) => videos.set(varios ? info.playlist_index ?? i + 1 : 1, buffer))
  }

  const resultado = []
  for (const e of elementos) {
    if (e.video && videos.has(e.indice)) resultado.push({ video: true, buffer: videos.get(e.indice) })
    else if (!e.video && e.foto) {
      const res = await fetch(e.foto, { signal: AbortSignal.timeout(60_000) })
      if (res.ok) resultado.push({ video: false, buffer: Buffer.from(await res.arrayBuffer()) })
    }
  }
  if (!resultado.length) throw new Error('no se pudo bajar ningún elemento')
  return resultado
}

export async function descargar(url, tipo = 'video', { varios = false, saltarFotos = false } = {}) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ytdlp-'))
  try {
    const esAudio = tipo === 'audio' || tipo === 'audioCompleto'

    const flags = {
      // 🔑 SELECTOR CORREGIDO:
      // - Video: obliga a descargar H.264 (avc1) y audio AAC (m4a) que son 100% compatibles con WhatsApp y MP4.
      // - Audio: busca el mejor audio disponible.
      format: esAudio
        ? (tipo === 'audioCompleto'
            ? 'bestaudio[format_id!*=preview]/bestaudio/best'
            : 'bestaudio[ext=m4a]/bestaudio/best')
        : 'bv*[vcodec^=avc1][height<=720]+ba[ext=m4a]/b[vcodec^=avc1][height<=720]/bv*[vcodec^=avc1]+ba/b',
      extractAudio: esAudio ? true : undefined,
      audioFormat: esAudio ? 'm4a' : undefined,
      mergeOutputFormat: esAudio ? undefined : 'mp4',
      // 🔑 Se eliminó recodeVideo y remuxVideo. Como el selector ya asegura H.264, 
      // el simple merge por defecto dará un MP4 perfecto sin que ffmpeg colapse.
      concurrentFragments: 4,
      playlistItems: varios ? '1:10' : undefined,
      noPlaylist: varios ? undefined : true,
      ignoreErrors: saltarFotos ? true : undefined,
      noWarnings: true,
      noProgress: true,
      maxFilesize: `${maxMb}M`,
      output: path.join(dir, '%(id)s.%(ext)s'),
      print: `after_move:%(.{${campos}})j`
    }

    let stdout
    try {
      const res = await ytdlp(url, flags, { timeout: 5 * 60_000, windowsHide: true })
      stdout = res.stdout
    } catch (e) {
      if (!saltarFotos || !e.stdout?.trim()) throw e
      stdout = e.stdout
    }

    const resultados = []
    for (const linea of stdout.trim().split(/\r?\n/)) {
      let info
      try { info = JSON.parse(linea) } catch { continue }
      if (!info.filepath || !fs.existsSync(info.filepath)) continue
      resultados.push({ buffer: await fs.promises.readFile(info.filepath), info })
    }
    if (!resultados.length) throw new Error(`no se generó ningún archivo (¿pesa más de ${maxMb} MB?)`)
    return resultados
  } catch (e) {
    if (e.code === 'ENOENT') throw new Error('yt-dlp no está instalado o no se pudo ejecutar')
    const error = new Error(e.stderr?.trim().split(/\r?\n/).pop() || e.message)
    error.privado = /logged-in|--cookies|login required|log in|private|empty media response/i.test(error.message)
    throw error
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true })
  }
}

const partes = 4
async function bajarParte(link, headers, desde, hasta) {
  let ultimo
  for (let intento = 0; intento < 3; intento++) {
    try {
      const res = await fetch(link, { headers: { ...headers, Range: `bytes=${desde}-${hasta}` }, signal: AbortSignal.timeout(60_000) })
      if (res.status !== 206) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length !== hasta - desde + 1) throw new Error('parte incompleta')
      return buf
    } catch (e) {
      ultimo = e
    }
  }
  throw ultimo
}

async function audioRapido(url) {
  const { stdout } = await ytdlp(url, {
    format: 'bestaudio[ext=m4a]/bestaudio/best',
    noPlaylist: true,
    noWarnings: true,
    print: '%(urls)s\n%(filesize)s\n%(http_headers)j'
  }, { timeout: 60_000, windowsHide: true })
  
  const [link, tam, headers] = stdout.trim().split(/\r?\n/)
  const total = Number(tam)
  if (!/^https?:/.test(link) || !total) throw new Error('sin link directo o sin tamaño')
  if (total > maxMb * 1024 * 1024) throw new Error(`pesa más de ${maxMb} MB`)

  const trozo = Math.ceil(total / partes)
  const bufs = await Promise.all(Array.from({ length: partes }, (_, i) =>
    bajarParte(link, JSON.parse(headers), i * trozo, Math.min(total, (i + 1) * trozo) - 1)))

  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'audio-'))
  try {
    const entrada = path.join(dir, 'crudo.m4a')
    const salida = path.join(dir, 'audio.m4a')
    await fs.promises.writeFile(entrada, Buffer.concat(bufs))
    await run('ffmpeg', ['-y', '-i', entrada, '-c', 'copy', '-movflags', '+faststart', salida], { timeout: 60_000, windowsHide: true })
    return await fs.promises.readFile(salida)
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true })
  }
}

export async function fragmentoAudio(url, segundos) {
  const { stdout } = await ytdlp(url, {
    format: 'bestaudio[ext=m4a]/bestaudio/best',
    noPlaylist: true,
    noWarnings: true,
    print: '%(urls)s\n%(http_headers)j\n%(duration)s'
  }, { timeout: 60_000, windowsHide: true })
  
  const [link, headers, duracion] = stdout.trim().split(/\r?\n/)
  if (!/^https?:/.test(link)) throw new Error('sin link directo')
  const inicio = Math.floor((Number(duracion) || 180) * 0.35)
  const cabeceras = Object.entries(JSON.parse(headers || '{}')).map(([k, v]) => `${k}: ${v}\r\n`).join('')

  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'fragmento-'))
  const salida = path.join(dir, 'clip.ogg')
  const recortar = entrada => run('ffmpeg', [
    '-y', ...(entrada === link && cabeceras ? ['-headers', cabeceras] : []), '-ss', String(inicio), '-t', String(segundos), '-i', entrada,
    '-vn', '-c:a', 'libopus', '-b:a', '48k', '-ac', '1', '-ar', '48000', salida
  ], { timeout: 90_000, windowsHide: true })
  try {
    try {
      await recortar(link)
    } catch {
      const completo = path.join(dir, 'completo.m4a')
      await fs.promises.writeFile(completo, await descargarYoutube(url, 'audio'))
      await recortar(completo)
    }
    return await fs.promises.readFile(salida)
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true })
  }
}

export async function descargarYoutube(url, tipo = 'audio') {
  const config = global.api?.marin
  if (!config?.url || !config?.key) throw new Error('Marin API no está configurada')

  const endpoint = tipo === 'audio' ? 'ytaudio' : 'ytvideo'
  const apiUrl = new URL(`${config.url.replace(/\/+$/, '')}/api/download/${endpoint}`)
  apiUrl.searchParams.set('url', url)
  apiUrl.searchParams.set('apiKey', config.key)

  // Video: usar el endpoint ytvideo de Marin API con el mismo flujo JSON/enlace que ytaudio.
  if (tipo !== 'audio') {
    apiUrl.searchParams.set('quality', '720')
    const respuesta = await fetch(apiUrl, { signal: AbortSignal.timeout(10 * 60_000) })
    const json = await respuesta.json().catch(() => null)
    if (!respuesta.ok || !json) {
      throw new Error(`Marin API ytvideo: HTTP ${respuesta.status}`)
    }

    const payload = json.result || json.data || json
    const enlace = payload.download_url || payload.dl || payload.url
    if (!json.status || !enlace || typeof enlace !== 'string') {
      console.error('Marin API ytvideo respuesta inválida:', json)
      throw new Error(payload.message || json.message || 'Marin API no devolvió un enlace de descarga de video')
    }

    const archivo = await fetch(enlace, { signal: AbortSignal.timeout(10 * 60_000) })
    if (!archivo.ok) throw new Error(`No se pudo descargar el video (HTTP ${archivo.status})`)
    const contentType = String(archivo.headers.get('content-type') || '').toLowerCase()
    if (contentType.startsWith('image/')) {
      throw new Error(`Marin API devolvió una imagen (${contentType}) en vez de un video`)
    }
    const buffer = Buffer.from(await archivo.arrayBuffer())
    if (!buffer.length) throw new Error('Marin API devolvió un video vacío')
    if (buffer.length > maxMb * 1024 * 1024) throw new Error(`El archivo supera el límite de ${maxMb} MB`)
    const firmaMp4 = buffer.indexOf(Buffer.from('ftyp'))
    if (firmaMp4 < 0 || firmaMp4 > 32) {
      throw new Error('Marin API no devolvió un MP4 válido; se rechazó la miniatura o respuesta incorrecta')
    }
    return buffer
  }

  // Audio conserva el flujo JSON/enlace que ya está funcionando.
  const respuesta = await fetch(apiUrl, { signal: AbortSignal.timeout(5 * 60_000) })
  const json = await respuesta.json().catch(() => null)
  if (!respuesta.ok || !json) throw new Error(`Marin API ${endpoint}: HTTP ${respuesta.status}`)

  const payload = json.result || json.data || json
  const enlace = payload.download_url || payload.dl || payload.url
  if (!json.status || !enlace || typeof enlace !== 'string') {
    console.error(`Marin API ${endpoint} respuesta inválida:`, json)
    throw new Error(payload.message || json.message || 'Marin API no devolvió un enlace de descarga')
  }

  const archivo = await fetch(enlace, { signal: AbortSignal.timeout(5 * 60_000) })
  if (!archivo.ok) throw new Error(`No se pudo descargar el archivo (HTTP ${archivo.status})`)
  const buffer = Buffer.from(await archivo.arrayBuffer())
  if (!buffer.length) throw new Error('Marin API devolvió un archivo vacío')
  if (buffer.length > maxMb * 1024 * 1024) throw new Error(`El archivo supera el límite de ${maxMb} MB`)
  return buffer
}

export const maxSegundos = 63 * 60

const pendientes = new Map()
const esperaConfirmacion = 60_000

const reaccionar = (conn, chat, key, emoji) => conn.sendMessage(chat, { react: { text: emoji, key } }).catch(() => {})

async function mandarArchivo(conn, chat, quoted, archivo, title, isAudio) {
  if (isAudio) {
    await conn.sendMessage(chat, { audio: archivo, mimetype: 'audio/mp4', fileName: `${title}.m4a`, ptt: false }, { quoted })
  } else {
    await conn.sendMessage(chat, { video: archivo, mimetype: 'video/mp4', fileName: `${title}.mp4` }, { quoted })
  }
}

export async function enviarYoutube(conn, m, video, isAudio, { confirmar = false, cobro = null } = {}) {
  if (video.seconds > maxSegundos) {
    await m.reply('_El video supera el límite de duración permitido (63 minutos)._')
    return false
  }

  const title = video.title || 'YouTube'

  const descarga = !confirmar || isAudio ? descargarYoutube(video.url, isAudio ? 'audio' : 'video') : null
  descarga?.catch(() => {})

  const details = `
- _*Título:* ${title}_
- _*Duración:* ${video.timestamp || 'Desconocida'}_
- _*Tipo:* ${isAudio ? 'Audio' : 'Video'}_
- _*Fuente:* YouTube_${confirmar ? `\n\n- _Reacciona con 👍 para descargar${isAudio ? 'la' : 'lo'}._` : ''}`.trim()

  const miniatura = video.thumbnail || video.image
  let enviado
  try {
    if (!miniatura) throw new Error('sin miniatura')
    enviado = await conn.sendMessage(m.chat, { image: { url: miniatura }, caption: details }, { quoted: m })
  } catch {
    enviado = await conn.sendMessage(m.chat, { text: details }, { quoted: m })
  }

  if (confirmar && enviado?.key?.id) {
    const id = enviado.key.id
    pendientes.set(id, {
      sender: m.sender, senderPn: m.pn?.(m.sender), chat: m.chat, quoted: m, clave: enviado.key,
      video, title, isAudio, descarga, cobro,
      timer: setTimeout(() => pendientes.delete(id), esperaConfirmacion).unref()
    })
    return true
  }

  await mandarArchivo(conn, m.chat, m, await descarga, title, isAudio)
  return true
}

export async function confirmarReaccion(conn, m) {
  if (m.mtype !== 'reactionMessage' || m.fromMe) return false
  const reactionKey = m.msg?.key || m.message?.reactionMessage?.key
  if (!reactionKey?.id) return false
  const p = pendientes.get(reactionKey.id)
  if (!p) return false
  if (m.sender !== p.sender && m.pn?.(m.sender) !== p.senderPn) return true
  if (!/^👍[\u{1F3FB}-\u{1F3FF}]?$/u.test(m.msg?.text || m.message?.reactionMessage?.text || '')) return true
  if (descargando.has(p.sender)) {
    await conn.sendMessage(p.chat, { text: mensajeDescargando }, { quoted: p.quoted }).catch(() => {})
    return true
  }

  clearTimeout(p.timer)
  pendientes.delete(reactionKey.id)

  const c = p.cobro
  if (c) {
    if (c.user.diamonds < c.precio) {
      await conn.sendMessage(p.chat, { text: mensajeSinDiamantes(c.precio, c.user, c.usedPrefix) }, { quoted: p.quoted }).catch(() => {})
      return true
    }
    c.user.diamonds -= c.precio
  }

  await reaccionar(conn, p.chat, p.clave, global.reacciones?.wait ?? '⏳')
  descargando.add(p.sender)
  try {
    const archivo = await (p.descarga ?? descargarYoutube(p.video.url, p.isAudio ? 'audio' : 'video'))
    await mandarArchivo(conn, p.chat, p.quoted, archivo, p.title, p.isAudio)
    await reaccionar(conn, p.chat, p.clave, global.reacciones?.success ?? '✅')
    if (c) await conn.sendMessage(p.chat, { text: mensajeCobro(c.precio, c.user.diamonds) }, { quoted: p.quoted }).catch(() => {})
  } catch (e) {
    console.error('❌ youtube:', e.message)
    if (c) c.user.diamonds += c.precio
    await reaccionar(conn, p.chat, p.clave, global.reacciones?.error ?? '❌')
    await conn.sendMessage(p.chat, { text: global.messages.error }, { quoted: p.quoted }).catch(() => {})
  } finally {
    descargando.delete(p.sender)
  }
  return true
}