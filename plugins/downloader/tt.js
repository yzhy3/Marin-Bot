import { precios, siHayTexto } from '../../lib/economia.js'
import { createRequire } from 'module'
import { getBuffer } from '../../lib/helpers/http.js'

const sharp = createRequire(import.meta.url)('sharp')
const maxFotos = 20
const thumb3 = await sharp(await getBuffer('https://marin-api.cc.cd/api/tools/tourl/f/7041686a.jpeg'))
  .resize(300, 300, { fit: 'cover' })
  .jpeg({ quality: 90 })
  .toBuffer()

const fkontak2 = {
  key: { participants: '0@s.whatsapp.net', remoteJid: 'status@broadcast', fromMe: false, id: 'DESCARGANDO' },
  message: {
    imageMessage: {
      caption: '𝗧𝗜𝗞𝗧𝗢𝗞',
      jpegThumbnail: thumb3
    }
  }
}

const newsletterContext = {
  forwardingScore: 999,
  isForwarded: true,
  forwardedNewsletterMessageInfo: {
    newsletterJid: '120363415145211181@newsletter',
    newsletterName: 'Marin Channel',
    serverMessageId: 1
  }
}

const API_URL = 'https://celestapi.qzz.io/api/download/tiktok'
const API_KEY = '7nonnly'
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

async function resolverUrlTiktok(url) {
  if (/vt\.tiktok\.com|vm\.tiktok\.com|\/t\//i.test(url)) {
    try {
      const res = await fetch(url, { method: 'HEAD', redirect: 'follow', headers: { 'User-Agent': BROWSER_UA } })
      return res.url.split('?')[0]
    } catch { return url }
  }
  return url
}

async function obtenerDeTikWM(url) {
  const endpoint = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`
  const res = await fetch(endpoint, {
    headers: { 'User-Agent': BROWSER_UA, 'Accept': 'application/json' },
    signal: AbortSignal.timeout(20_000)
  })

  const text = await res.text()
  try {
    const json = JSON.parse(text)
    if (json.code !== 0 || !json.data) throw new Error(json.msg || 'TikWM rechazó el video')

    const d = json.data
    const isPhoto = Array.isArray(d.images) && d.images.length > 0

    return {
      title: d.title || '',
      is_photo: isPhoto,
      images: isPhoto ? d.images.map(img => typeof img === 'string' ? img : img.url) : [],
      media: {
        hd: d.hdplay || d.play,
        no_watermark: d.play
      }
    }
  } catch (e) {
    throw new Error('TikWM falló o devolvió HTML')
  }
}

async function descargarVideoDirecto(videoUrl) {
  const res = await fetch(videoUrl, {
    headers: {
      'User-Agent': BROWSER_UA,
      'Referer': videoUrl.includes('tikwm') ? 'https://www.tikwm.com/' : 'https://www.tiktok.com/'
    },
    signal: AbortSignal.timeout(60_000)
  })
  if (!res.ok) throw new Error(`Error al descargar video (HTTP ${res.status})`)
  return Buffer.from(await res.arrayBuffer())
}

async function obtenerDeRender(url) {
  const endpoint = `${API_URL}?url=${encodeURIComponent(url)}&apiKey=${API_KEY}`
  const res = await fetch(endpoint, { headers: { 'User-Agent': BROWSER_UA }, signal: AbortSignal.timeout(45_000) })
  const text = await res.text()
  try {
    const json = JSON.parse(text)
    if (!json?.status || !json?.data) throw new Error(json?.error || 'Error en API')
    return json.data
  } catch (e) {
    throw new Error(`Render falló (HTTP ${res.status})`)
  }
}

function fakeQuote(chat) {
  return { ...fkontak2, key: { ...fkontak2.key, remoteJid: chat } }
}

async function mandarFotos(conn, m, fotos) {
  const lista = fotos.slice(0, maxFotos)
  for (const link of lista) {
    const imagen = await sharp(await getBuffer(link)).jpeg({ quality: 92 }).toBuffer()
    const payload = { image: imagen, contextInfo: newsletterContext }
    try {
      await conn.sendMessage(m.chat, payload, { quoted: fakeQuote(m.chat) })
    } catch (error) {
      console.error('TikTok: error con mensaje citado falso, usando mensaje original:', error.message)
      await conn.sendMessage(m.chat, payload, { quoted: m })
    }
  }
}

let handler = async (m, { conn, args }) => {
  let url = args[0] || ''
  if (!/^https?:\/\/\S*tiktok\.com\//i.test(url)) {
    await m.reply('_Ingresa el link del video o las fotos de TikTok que quieres descargar._')
    return false
  }

  await m.espera()
  try {
    url = await resolverUrlTiktok(url)

    let data
    try {
      data = await obtenerDeTikWM(url)
    } catch (err) {
      console.log('TikWM falló, usando Render como respaldo:', err.message)
      data = await obtenerDeRender(url)
    }

    if (data.is_photo || (Array.isArray(data.images) && data.images.length > 0)) {
      if (!data.images?.length) throw new Error('La publicación no tiene fotos')
      await mandarFotos(conn, m, data.images)
      return true
    }

    const targetUrl = data.media?.hd || data.media?.no_watermark
    if (!targetUrl) throw new Error('No se encontró el enlace del video')
    const buffer = await descargarVideoDirecto(targetUrl)
    const payload = {
      video: buffer,
      mimetype: 'video/mp4',
      caption: data.title ? `🎄 *${data.title}* 🎁 Feliz Navidad ❄️` : '',
      contextInfo: newsletterContext
    }

    try {
      await conn.sendMessage(m.chat, payload, { quoted: fakeQuote(m.chat) })
    } catch (error) {
      console.error('TikTok: error con mensaje citado falso, usando mensaje original:', error.message)
      await conn.sendMessage(m.chat, payload, { quoted: m })
    }
    return true
  } catch (e) {
    console.error('tiktok:', e.message)
    await m.reply(global.messages?.error || '_Ocurrió un error al descargar el contenido._')
    return false
  }
}

handler.command = ['tiktok', 'tt']
handler.help = ['tiktok']
handler.tags = ['dl']
handler.descarga = true
handler.registered = true
handler.diamonds = siHayTexto(precios.descarga)
export default handler
