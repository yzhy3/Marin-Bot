import sharp from 'sharp'
import { nombreDe } from '../../lib/simple.js'
import { getBuffer } from '../../lib/helpers/http.js'
import { getTarget } from '../../lib/simple.js'

const api = 'https://api.some-random-api.com/canvas/'

async function subirArchivoMarin(buffer, nombre, mime = 'application/octet-stream') {
  const config = global.api?.marin
  if (!config?.url || !config?.key) throw new Error('Falta configurar global.api.marin en settings.js')

  const form = new FormData()
  form.append('file', new Blob([buffer], { type: mime }), nombre)

  const endpoint = new URL('/api/tools/tourl', config.url)
  endpoint.searchParams.set('apiKey', config.key)

  const res = await fetch(endpoint, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(2 * 60_000)
  })

  const json = await res.json().catch(() => ({}))
  const url = json?.result?.files?.[0]?.url || json?.result?.url || json?.url

  if (!res.ok || json?.status === false || !url || !/^https?:\/\//i.test(url)) {
    throw new Error(json?.message || json?.creator || `Marin API tourl: HTTP ${res.status}`)
  }

  return { url, temporal: false }
}


const efectosFoto = {
  simp: 'misc/simpcard',
  horny: 'misc/horny',
  wasted: 'overlay/wasted',
  carcel: 'overlay/jail',
  passed: 'overlay/passed',
  comunista: 'overlay/comrade',
  triggered: 'overlay/triggered',
  corazon: 'misc/heart',
  arcoiris: 'overlay/gay',
  vidrio: 'overlay/glass',
  byn: 'filter/greyscale',
  invertir: 'filter/invert',
  sepia: 'filter/sepia',
  pixelar: 'filter/pixelate',
  borroso: 'filter/blur'
}
const aliasFoto = { simpcard: 'simp', jail: 'carcel', preso: 'carcel', comrade: 'comunista', heart: 'corazon', gris: 'byn', blur: 'borroso', pixel: 'pixelar' }

const efectosTexto = {
  tweet: 'misc/tweet',
  ytcomment: 'misc/youtube-comment',
  oogway: 'misc/oogway',
  estupido: 'misc/its-so-stupid',
  mentiroso: 'misc/lied'
}
const aliasTexto = { tuit: 'tweet', comentario: 'ytcomment', stupid: 'estupido', lied: 'mentiroso' }

const esImagen = x => x && (/^image\//.test(x.mimetype || '') || x.mtype === 'stickerMessage')
const tiempoReciente = 3 * 60_000
const recientes = new Map()

function guardarReciente(m) {
  const ahora = Date.now()
  for (const [clave, r] of recientes) if (ahora - r.hora > tiempoReciente) recientes.delete(clave)
  recientes.set(`${m.chat}|${m.sender}`, { msg: m, hora: ahora })
}

function imagenReciente(m) {
  const r = recientes.get(`${m.chat}|${m.sender}`)
  return r && Date.now() - r.hora <= tiempoReciente ? r.msg : null
}

async function fotoPerfil(conn, jids) {
  for (const jid of [...new Set(jids.filter(Boolean))]) {
    try { return await getBuffer(await conn.profilePictureUrl(jid, 'image')) } catch {}
  }
  return null
}

async function linkFoto(conn, m, objetivo, mencionado) {
  const src = esImagen(m) ? m : esImagen(m.quoted) ? m.quoted : !mencionado ? imagenReciente(m) : null
  const buffer = src
    ? await src.download()
    : await fotoPerfil(conn, [objetivo, m.pn(objetivo), objetivo === m.sender && m.key.participant, objetivo === m.sender && m.key.participantAlt])
  if (!buffer) return null
  const png = await sharp(buffer).resize(512, 512, { fit: 'inside', withoutEnlargement: true }).png().toBuffer()
  const { url } = await subirArchivoMarin(png, 'foto.png', 'image/png')
  return url
}

let handler = async (m, { conn, text, command, usedPrefix, user }) => {
  const cmd = command.toLowerCase()
  const foto = aliasFoto[cmd] || (efectosFoto[cmd] ? cmd : null)
  const conTexto = aliasTexto[cmd] || (efectosTexto[cmd] ? cmd : null)

  const mencionado = getTarget(m, '')
  const objetivo = mencionado || m.sender
  const who = m.pn(objetivo)
  let params = {}
  if (conTexto) {
    const escrito = text.replace(/@\d+/g, '').trim() || (conTexto !== 'mentiroso' && !m.mentionedJid?.length ? (m.quoted?.text || '').trim() : '')
    if (!escrito && conTexto !== 'mentiroso') {
      await m.reply(`_Escribe un texto, por ejemplo: *${usedPrefix + command} hola a todos*_`)
      return false
    }
    if (escrito.length > 150) {
      await m.reply('_El texto no puede pasar de *150* caracteres._')
      return false
    }
    const nombre = nombreDe(conn, m, who) || who.split('@')[0]
    params = {
      tweet: { displayname: nombre, username: nombre.toLowerCase().replace(/\s+/g, ''), comment: escrito, theme: 'dark' },
      ytcomment: { username: nombre, comment: escrito },
      oogway: { quote: escrito },
      estupido: { dog: escrito },
      mentiroso: { username: nombre }
    }[conTexto]
  }

  await m.espera('ð¨')
  try {
    const ruta = foto ? efectosFoto[foto] : efectosTexto[conTexto]
    const avatar = await linkFoto(conn, m, objetivo, !!mencionado)
    if (!avatar) {
      const quien = objetivo === m.sender ? 'tu foto de perfil' : `la foto de perfil de *${nombreDe(conn, m, who) || who.split('@')[0]}*`
      await m.reply(`- _No pude ver ${quien}, puede que estÃ© oculta._ ð\n- _Manda una imagen con *${usedPrefix + command}* o responde a una imagen._`)
      return false
    }
    const query = new URLSearchParams({ ...params, avatar })
    const image = await getBuffer(`${api}${ruta}?${query}`, { timeout: 45_000 })
    await conn.sendMessage(m.chat, { image }, { quoted: m })
  } catch (e) {
    console.error(`â ${command}:`, e.message)
    await m.reply(global.messages.error)
    return false
  }
}

handler.command = [...Object.keys(efectosFoto), ...Object.keys(aliasFoto), ...Object.keys(efectosTexto), ...Object.keys(aliasTexto)]
handler.help = ['sim']
handler.tags = ['tools']
handler.registered = true

handler.before = m => {
  if (!m.fromMe && esImagen(m)) guardarReciente(m)
}

export default handler