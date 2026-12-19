import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { addExif } from '../sticker.js'

const sleep = ms => new Promise(r => setTimeout(r, ms))
const gifsDir = fileURLToPath(new URL('../../src/gifs/', import.meta.url))
const stickersDir = fileURLToPath(new URL('../../src/stickers/', import.meta.url))
const stickerCache = new Map()

export const gifsActivos = chat => global.db?.data?.chats?.[chat]?.gifs !== false

export async function enEspera(m, user) {
  const falta = 5000 - (Date.now() - (user.ultimaApuesta || 0))
  if (falta > 0) {
    await m.reply(`_Espera *${Math.ceil(falta / 1000)}s* para volver a jugar._ ⏳`)
    return true
  }
  user.ultimaApuesta = Date.now()
  return false
}

export async function sendMedias(sock, chat, medias, quoted) {
  for (const [i, media] of medias.entries()) {
    await sock.sendMessage(
      chat,
      { [media.type]: { url: media.url }, ...(media.caption ? { caption: media.caption } : {}) },
      { quoted }
    )
    if (i < medias.length - 1) await sleep(700)
  }
}

export async function sendGif(sock, chat, name, caption, quoted, extra = {}) {
  if (!gifsActivos(chat)) return false
  const file = path.join(gifsDir, `${name}.mp4`)
  if (!fs.existsSync(file)) return false

  try {
    await sock.sendMessage(
      chat,
      { video: { url: file }, gifPlayback: true, ...(caption ? { caption } : {}), ...extra },
      { quoted }
    )
    return true
  } catch (e) {
    console.error(`❌ No se pudo enviar el gif ${name}:`, e.message)
    return false
  }
}

export async function sendSticker(sock, chat, name, quoted) {
  if (!gifsActivos(chat)) return false
  const file = path.join(stickersDir, `${name}.webp`)
  if (!fs.existsSync(file)) return false

  try {
    if (!stickerCache.has(name)) stickerCache.set(name, addExif(fs.readFileSync(file)))
    await sock.sendMessage(chat, { sticker: stickerCache.get(name) }, { quoted })
    return true
  } catch (e) {
    console.error(`❌ No se pudo enviar el sticker ${name}:`, e.message)
    return false
  }
}

export async function sendResult(sock, m, name, texto, { sticker = false, wait = 2500, mentions, fallback } = {}) {
  const enviado = (sticker && await sendSticker(sock, m.chat, name, m)) ||
                  await sendGif(sock, m.chat, name, '', m)

  if (enviado) await sleep(wait)
  return m.reply(enviado ? texto : (fallback ?? texto), mentions ? { mentions } : {})
}