import yts from 'yt-search'
import { precios, mensajeSinDiamantes } from '../../lib/economia.js'

const api = 'https://celestapi.qzz.io'
const key = 'marin-bot'
const videoApi = 'https://marin-api.cc.cd'
const videoApiKey = 'marin-api'

const comandosAudio = ['play', 'ytmp3', 'yt']
const comandosVideo = ['play2', 'ytmp4', 'yt2']

const newsletterJid = '120363415145211181@newsletter'
const newsletterName = 'Marin Channel'
const newsletterContext = {
  forwardingScore: 999,
  isForwarded: true,
  forwardedNewsletterMessageInfo: {
    newsletterJid,
    newsletterName,
    serverMessageId: 1
  }
}

const esLink = texto => /youtube\.com|youtu\.be/.test(texto || '')
const precio = command => comandosVideo.includes(command) ? precios.videoYoutube : precios.descarga

let handler = async (m, { conn, args, text, command, user, usedPrefix }) => {
  if (!text) return m.reply('_Escribe lo que quieres buscar._')

  const isAudio = comandosAudio.includes(command)
  const conLink = esLink(args[0])
  const costo = precio(command)

  if (!conLink && user.diamonds < costo) {
    return m.reply(mensajeSinDiamantes(costo, user, usedPrefix))
  }

  await m.espera()

  try {
    let video
    if (!conLink) {
      const search = await yts(text)
      video = search.videos?.[0]
      if (!video) {
        await m.reply('_No se encontraron resultados._')
        return false
      }
    } else {
      const url = args[0]
      const id = url.split('v=')[1]?.split('&')[0] || url.split('/').pop().split('?')[0]
      video = { ...(await yts({ videoId: id }).catch(() => null)), url }
    }

    const videoUrl = video.url || args[0]
    const dlEndpoint = isAudio
      ? `${api}/api/download/ytaudio?url=${encodeURIComponent(videoUrl)}&apiKey=${encodeURIComponent(key)}`
      : `${videoApi}/api/download/ytvideo?url=${encodeURIComponent(videoUrl)}&quality=720&apiKey=${encodeURIComponent(videoApiKey)}`
    const apiResponse = await fetch(dlEndpoint)
    if (!apiResponse.ok) throw new Error(`API HTTP ${apiResponse.status}`)
    const resDl = await apiResponse.json()
    const payload = resDl?.result || resDl?.data || {}
    const dl = payload.download_url || payload.dl

    if (!resDl?.status || !dl) {
      console.error('Error en respuesta API:', resDl)
      await m.reply(global.messages?.error || '_No se pudo descargar desde la API._')
      return false
    }

    const title = payload.title || video.title || 'YouTube'
    const canal = payload.channel || payload.author || video.author?.name || 'Desconocido'
    const duracion = payload.duration || video.timestamp || '0:00'
    const thumbnail = payload.thumbnail || video.thumbnail || null

    if (!conLink && costo > 0) user.diamonds -= costo

    const caption = isAudio
      ? `00:00 ━━━━⬤─────── ${duracion}

» _${title}_

» 𝙀𝙉𝙑𝙄𝘼𝙉𝘿𝙊 𝘼𝙐𝘿𝙄𝙊
» 𝘼𝙂𝙐𝘼𝙍𝘿𝙀 𝙐𝙉 𝙋𝙊𝘾𝙊 . . .

*⇆‌ ㅤ ㅤ◁ㅤㅤ❚❚ㅤㅤ▷ㅤ ㅤㅤ↻*`
      : `【 ✿ 】 _\`୨୧ Download\` ───── *${title}*_

> _✐ \`Canal\` ── ${canal}_
> _ⴵ \`Duración\` ── ${duracion}_
> _ \`Enlace\` ── ${videoUrl}_

> _──  ִ    ۟  *¡Enviando video, por favor espera!*_`

    if (thumbnail) {
      await conn.sendMessage(m.chat, {
        image: { url: thumbnail },
        caption,
        ...(isAudio ? { contextInfo: newsletterContext } : {})
      }, { quoted: m }).catch(() => m.reply(caption))
    } else {
      await m.reply(caption)
    }

    const mediaRes = await fetch(dl)
    if (!mediaRes.ok) throw new Error(`Error al bajar archivo (HTTP ${mediaRes.status})`)
    const mediaBuffer = Buffer.from(await mediaRes.arrayBuffer())

    if (!mediaBuffer.length) {
      await m.reply('_Error al procesar el archivo descargado._')
      return false
    }

    const safeName = title.replace(/[^\w\s-]/g, '').trim() || 'media'

    if (isAudio) {
      await conn.sendMessage(m.chat, {
        audio: mediaBuffer,
        mimetype: 'audio/mpeg',
        fileName: `${safeName}.mp3`,
        ptt: false,
        contextInfo: newsletterContext
      }, { quoted: m })
    } else {
      await conn.sendMessage(m.chat, {
        video: mediaBuffer,
        mimetype: 'video/mp4',
        fileName: `${safeName}.mp4`
      }, { quoted: m })
    }

    return true
  } catch (e) {
    console.error('youtube:', e.message)
    await m.reply(global.messages?.error || '_Ocurrió un error inesperado. Intenta de nuevo._')
    return false
  }
}

handler.command = [...comandosAudio, ...comandosVideo]
handler.descarga = true
handler.registered = true
handler.help = ['play', 'play2']
handler.tags = ['dl']
handler.diamonds = (m, { args, command }) => esLink(args[0]) ? precio(command) : 0

export default handler
