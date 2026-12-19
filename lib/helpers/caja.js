import fs from 'fs'
import { fileURLToPath } from 'url'

export const separador = '──'

export function caja(titulo, lineas = [], ancho = 16) {
  const raya = '━'.repeat(ancho)
  const cuerpo = lineas.map(l => (l === separador ? `┃${raya}` : `┃${l}`))
  const arriba = titulo == null
    ? [`╭${raya}`]
    : [`╭${raya}`, `┃${titulo}`, ...(lineas.length ? [`┃${raya}`] : [])]
  return [...arriba, ...cuerpo, `╰${raya}`].join('\n')
}

export function lineaResultado(apuesta, premio) {
  const neto = premio - apuesta
  if (neto > 0) return `- _¡Ganaste *${neto}* monedas!_ 😸`
  if (neto < 0) return `- _¡Perdiste *${-neto}* monedas!_ 😿`
  return '- _¡Empate! Recuperas tu apuesta_ 😐'
}

export const lineaSaldo = saldo => `- _Saldo actual: *${saldo}* monedas_ 💰`

const fotoPorDefecto = fileURLToPath(new URL('../../media/user.jpg', import.meta.url))

export function defaultProfilePic() {
  return fs.existsSync(fotoPorDefecto) ? fs.readFileSync(fotoPorDefecto) : null
}

const carpetaImagenes = new URL('../../src/img/', import.meta.url)

export function conImagen(conn, m, archivo, texto) {
  const ruta = fileURLToPath(new URL(archivo, carpetaImagenes))
  if (!fs.existsSync(ruta)) return m.reply(texto)
  return conn.sendMessage(m.chat, { image: fs.readFileSync(ruta), caption: texto }, { quoted: m })
}

export async function profileImage(sock, jid) {
  try {
    return { url: await sock.profilePictureUrl(jid, 'image') }
  } catch {
    return defaultProfilePic()
  }
}
