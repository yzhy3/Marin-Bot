import { getJson } from '../../lib/helpers/http.js'

const SYSTEM = `Eres Lara, la asistente oficial de Marin-MD. Hablas español, eres amable, explicas los comandos con ejemplos claros, te presentas cuando te saludan y NUNCA inventas comandos fuera de la lista.`

// Compactamos el catálogo al mínimo para que no rompa el límite de caracteres de la URL
function obtenerCatalogoCompacto() {
  const lista = Object.values(global.plugins || {})
    .map(plugin => {
      if (!plugin?.command) return null
      const cmds = Array.isArray(plugin.command) ? plugin.command : [plugin.command]
      const nombres = cmds
        .filter(Boolean)
        .map(c => (c instanceof RegExp ? c.source.replace(/[\^$]/g, '') : String(c)))
        .join(', ')
      const desc = plugin.desc || plugin.description || (Array.isArray(plugin.help) ? plugin.help[0] : plugin.help) || ''
      return nombres ? `${nombres}${desc ? `: ${desc}` : ''}` : null
    })
    .filter(Boolean)
  
  // Limitamos a ~2500 caracteres para evitar error 414 (URL muy larga)
  return lista.join(' | ').slice(0, 2500)
}

async function consultarLara(texto, incluirCatalogo = true) {
  const promptFinal = incluirCatalogo ?
    `${SYSTEM}\nComandos disponibles: ${obtenerCatalogoCompacto()}` :
    SYSTEM
  
  const apiUrl = `${global.api.marin.url}/api/ai/gemini?apiKey=${encodeURIComponent(global.api.marin.key)}&text=${encodeURIComponent(texto)}&promptSystem=${encodeURIComponent(promptFinal)}`
  
  const json = await getJson(apiUrl, { timeout: 25_000 })
  const replyText = json?.data?.response || json?.result || json?.response || json?.text
  
  if (!json?.status && !replyText) {
    throw new Error(json?.message || 'Respuesta vacía de la API')
  }
  
  return replyText
}

function laraActiva(m, settings) {
  const chat = settings || global.db?.data?.chats?.[m.chat] || {}
  return chat.lara === true
}

// EXPLICAR COMANDOS
const handler = async (m, { text, settings, usedPrefix }) => {
  if (!laraActiva(m, settings)) {
    return m.reply(`🔴 La IA Lara está desactivada. Usa *${usedPrefix || '.'}on lara* para activarla.`)
  }
  
  if (!text) {
    return m.reply(`🌸 *LARA | AYUDA MARIN-MD*\n\nEjemplo: *${usedPrefix || '.'}infocomando sticker*`)
  }
  
  if (m.espera) await m.espera('⏳')
  else await m.react('⏳')
  
  try {
    const respuesta = await consultarLara(
      `Explica el comando "${text}". Indica su función, cómo se usa y da ejemplos. No inventes información.`,
      true
    )
    
    await m.reply(`🌸 *LARA | MARIN-MD*\n\n${respuesta}`)
    await m.react('✅')
  } catch (error) {
    console.error('[LARA]', error.message)
    await m.reply('❌ Error al consultar Marin-CC.')
  }
}

handler.command = /^infocomando$/i
handler.help = ['infocomando <comando>']
handler.tags = ['ai']
handler.desc = 'Explica los comandos de Marin-MD'

// IA POR MENCIÓN
handler.before = async function(m, { conn, settings }) {
  if (m.fromMe || !m.text) return false
  if (!laraActiva(m, settings)) return false
  
  const botId = (conn.user?.id || '').split(':')[0].split('@')[0]
  const menciones = m.mentionedJid || m.msg?.contextInfo?.mentionedJid || []
  
  const mencionado = menciones.some(jid => jid.split(':')[0].split('@')[0] === botId)
  if (!mencionado) return false
  
  const pregunta = m.text.replace(/@\d{5,16}/g, '').trim()
  
  if (m.espera) await m.espera('⏳')
  else await m.react('⏳')
  
  try {
    // Solo enviamos el catálogo si parece preguntar por comandos/ayuda, así ahorramos URL en charla normal
    const pideAyuda = /comando|ayuda|menu|menú|usar|sirve|funciona|hacer/i.test(pregunta)
    const respuesta = await consultarLara(
      pregunta || 'Preséntate brevemente como Lara, la asistente de Marin-MD.',
      pideAyuda
    )
    
    await m.reply(`🌸 *LARA | MARIN-MD*\n\n${respuesta}`)
    await m.react('✅')
  } catch (error) {
    console.error('[LARA]', error.message)
    await m.reply('❌ Lara no pudo conectarse con Marin-CC.')
  }
  
  return true
}

export default handler