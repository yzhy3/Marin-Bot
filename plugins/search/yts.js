import fs from 'fs'
import yts from 'yt-search'
import { fileURLToPath } from 'url'
import { enviarYoutube } from '../../lib/helpers/ytdlp.js'
import { precios } from '../../lib/economia.js'

const banner = fileURLToPath(new URL('../../src/img/yts.jpg', import.meta.url))
const maxResultados = 10
const duracionSesion = 60 * 60 * 1000

const sessions = new Map()
const comandosAudio = ['ytsearch', 'yts', 'youtubesearch', 'ytsmp3']
const comandosVideo = ['yts2', 'ytsmp4']

const leerEleccion = text => (text || '').trim().match(/^(\d{1,2})(?:\s+(audio|a|mp3|video|v|mp4))?$/i)
const esAudio = (command, eleccion) => !comandosVideo.includes(command) && !/^(video|v|mp4)$/i.test(eleccion[2] || '')

let handler = async (m, { conn, text, usedPrefix, command }) => {
  if (!text) return m.reply(`_Escribe *${usedPrefix + command} <texto>* para buscar en YouTube._ 🎥`)
  
  const session = sessions.get(m.sender)
  
  const eleccion = leerEleccion(text)
  if (eleccion && session) {
    if (session.descargando) { await m.reply('_Ya estás descargando un archivo, espera un momento..._ ⏳'); return false }
    
    const video = session.videos[Number(eleccion[1]) - 1]
    if (!video) { await m.reply(`_Elige un número de la lista (1 a ${session.videos.length})._`); return false }
    
    const isAudio = esAudio(command, eleccion)
    
    session.descargando = true
    await m.espera()
    try {
      return await enviarYoutube(conn, m, video, isAudio)
    } catch (e) {
      console.error('❌ yts:', e.message)
      await m.reply(global.messages.error)
      return false
    } finally {
      session.descargando = false
    }
  }
  
  await m.espera('🔍')
  
  try {
    const videos = (await yts(text)).videos.slice(0, maxResultados)
    
    if (!videos.length) {
      await m.reply(`_No encontré resultados para *${text}* en YouTube, inténtalo de nuevo._ 🔄`)
      return false
    }
    
    const lista = videos.map((v, i) => [
      `*${i + 1}.* _*${v.title}*_`,
      `- _Autor: ${v.author?.name || 'Desconocido'}_`,
      `- _Duración: ${v.timestamp}_`,
      `- _Publicado: ${v.ago || 'N/D'}_`
    ].join('\n')).join('\n\n')
    
    const caption =
      `- _Escribe *${usedPrefix}yts <número>* para descargar un audio._ 🎵\n` +
      `- _Escribe *${usedPrefix}yts2 <número>* para descargar un video._ 🎬\n\n` +
      `_*Resultados para:* ${text}_\n\n${lista}`
    
    if (fs.existsSync(banner)) {
      await conn.sendMessage(m.chat, { image: fs.readFileSync(banner), caption }, { quoted: m })
    } else {
      await m.reply(caption)
    }
    
    clearTimeout(session?.timer)
    sessions.set(m.sender, {
      descargando: false,
      videos: videos.map(v => ({ url: v.url, title: v.title, timestamp: v.timestamp, seconds: v.seconds, thumbnail: v.thumbnail || v.image })),
      timer: setTimeout(() => sessions.delete(m.sender), duracionSesion).unref()
    })
  } catch (e) {
    console.error('❌ yts:', e.message)
    await m.reply(global.messages.error)
    return false
  }
}

handler.command = [...comandosAudio, ...comandosVideo]
handler.help = ['ytsearch']
handler.tags = ['bs']
handler.registered = true
handler.diamonds = (m, { text, command }) => {
  const eleccion = leerEleccion(text)
  if (!eleccion || !sessions.has(m.sender)) return 0
  return esAudio(command, eleccion) ? precios.descarga : precios.videoYoutube
}

export default handler