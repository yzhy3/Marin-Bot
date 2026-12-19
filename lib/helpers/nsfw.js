import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { leerDatos, elegirSinRepetir } from '../simple.js'
import { precios, mensajeCobro, mensajeSinDiamantes } from '../economia.js'

const dirNsfw = fileURLToPath(new URL('../../src/data/nsfw/', import.meta.url))
const intentos = 3

const aliasCategorias = {
  boobs: 'nsfw-boobs', pechos: 'nsfw-boobs', senos: 'nsfw-boobs', tetas: 'nsfw-boobs',
  pussy: 'nsfw-pussy', vagina: 'nsfw-pussy', cuca: 'nsfw-pussy', chocho: 'nsfw-pussy',
  penis: 'nsfw-pene', verga: 'nsfw-pene', pito: 'nsfw-pene', pene: 'nsfw-pene',
  culo: 'nsfw-ass', ass: 'nsfw-ass', nalgas: 'nsfw-ass', booty: 'nsfw-ass',
  porno: 'nsfw-porn', porn: 'nsfw-porn',
  sado: 'nsfw-bdsm', sadomaso: 'nsfw-bdsm', bdsm: 'nsfw-bdsm',
  leche: 'nsfw-cum', corrida: 'nsfw-cum', cum: 'nsfw-cum',
  pies: 'nsfw-foot', foot: 'nsfw-foot', 
  furry: 'nsfw-furry', furro: 'nsfw-furry',

  boobsh: 'hentai-boobs', pechosh: 'hentai-boobs', senosh: 'hentai-boobs', tetash: 'hentai-boobs',
  pussyh: 'hentai-pussy', vaginah: 'hentai-pussy', cucah: 'hentai-pussy', chochoh: 'hentai-pussy',
  bootyh: 'hentai-ass', culoh: 'hentai-ass', nalgash: 'hentai-ass', assh: 'hentai-ass',
  sadoh: 'hentai-bdsm', sadomasoh: 'hentai-bdsm', bdsmh: 'hentai-bdsm',
  lecheh: 'hentai-cum', corridah: 'hentai-cum', cumh: 'hentai-cum',
  lewdh: 'hentai-ecchi', ecchi: 'hentai-ecchi',
  piesh: 'hentai-foot', footh: 'hentai-foot',
  furryh: 'hentai-furry', furroh: 'hentai-furry',
}

export const compartidos = ['yuri', 'lesbianas', 'cum', 'leche']

const nombreBase = archivo =>
  archivo.startsWith('hentai-') ? `${archivo.slice('hentai-'.length)}h` : archivo.replace(/^nsfw-/, '')

function tieneLinks(archivo) {
  try {
    const datos = JSON.parse(fs.readFileSync(path.join(dirNsfw, `${archivo}.json`), 'utf8'))
    return Array.isArray(datos) && datos.length > 0
  } catch {
    return false
  }
}

export function categorias() {
  let archivos = []
  try {
    archivos = fs.readdirSync(dirNsfw)
      .filter(f => /^(hentai|nsfw)-.+\.json$/.test(f))
      .map(f => f.slice(0, -5))
      .filter(tieneLinks)
  } catch {}
  const mapa = {}
  for (const a of archivos) mapa[nombreBase(a)] = a
  for (const [alias, a] of Object.entries(aliasCategorias)) if (archivos.includes(a)) mapa[alias] = a
  return mapa
}

export function comandosMenu(tipo) {
  return [...new Set(Object.values(categorias()))]
    .filter(a => a.startsWith(`${tipo}-`))
    .map(nombreBase)
    .sort()
}

const esVideo = url => /\.(mp4|webm|gif)(\?|$)/i.test(url)

export async function enviarCategoria(conn, m, archivo, user, usedPrefix = '.') {
  const precio = precios.nsfw

  const links = leerDatos(path.join('nsfw', archivo), [])
  if (!links.length) {
    await m.reply('_Esa categoría está vacía._ 😴')
    return false
  }

  if (user.diamonds < precio) {
    await m.reply(mensajeSinDiamantes(precio, user, usedPrefix))
    return false
  }

  for (let i = 0; i < intentos; i++) {
    const url = elegirSinRepetir(`${archivo}:${m.chat}`, links)
    const caption = mensajeCobro(precio, user.diamonds - precio)
    try {
      await conn.sendMessage(m.chat, {
        ...(esVideo(url) ? { video: { url }, gifPlayback: true } : { image: { url } }),
        caption
      }, { quoted: m })
      user.diamonds -= precio
      return true
    } catch (e) {
      console.error(`❌ ${archivo}: link caído ${url} (${e.message})`)
    }
  }

  await m.reply('_No se pudo enviar la foto, no se te cobró nada._')
  return false
}
