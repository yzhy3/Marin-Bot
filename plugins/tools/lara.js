import { getJson } from '../../lib/helpers/http.js'

const SYSTEM_PROMPT = `Eres Lara, la asistente de Marin-MD. Hablas español, respondes con amabilidad y claridad, te presentas cuando te saludan, explicas los comandos con ejemplos prácticos y nunca inventas comandos que no estén en la lista.`

const getChatConfig = (m, settings) => {
  if (settings && typeof settings === 'object') return settings
  return global.db?.data?.chats?.[m.chat] || {}
}

const isLaraEnabled = (m, settings) => {
  const cfg = getChatConfig(m, settings)
  return Boolean(cfg.lara)
}

const buildCompactCatalog = () => {
  const plugins = Object.values(global.plugins || {})
  const entries = []
  
  for (const p of plugins) {
    if (!p || !p.command) continue
    const rawCmds = Array.isArray(p.command) ? p.command : [p.command]
    const names = rawCmds
      .filter(Boolean)
      .map(cmd => (cmd instanceof RegExp ? cmd.source.replace(/[\^$]/g, '') : String(cmd)))
      .filter(Boolean)
    
    if (!names.length) continue
    
    const info = p.desc || p.description || (Array.isArray(p.help) ? p.help[0] : p.help) || ''
    entries.push(info ? `${names.join('/')}: ${info}` : names.join('/'))
  }
  
  return entries.join(' | ').slice(0, 2500)
}

const askLara = async (promptText, withCatalog = false) => {
  const catalog = withCatalog ? buildCompactCatalog() : ''
  const fullSystem = catalog ?
    `${SYSTEM_PROMPT}\nComandos disponibles: ${catalog}` :
    SYSTEM_PROMPT
  
  const endpoint =
    `${global.api.marin.url}/api/ai/gemini` +
    `?apiKey=${encodeURIComponent(global.api.marin.key)}` +
    `&text=${encodeURIComponent(promptText)}` +
    `&promptSystem=${encodeURIComponent(fullSystem)}`
  
  const res = await getJson(endpoint, { timeout: 25_000 })
  const text = res?.data?.response || res?.result || res?.response || res?.text
  
  if (!text) {
    throw new Error(res?.message || 'Sin respuesta de la API')
  }
  
  return text
}

const setLoading = async (m, emoji = '⏳') => {
  try {
    if (typeof m.espera === 'function') {
      await m.espera(emoji)
    } else if (typeof m.react === 'function') {
      await m.react(emoji)
    }
  } catch {}
}

const setDone = async (m, emoji = '✅') => {
  try {
    if (typeof m.react === 'function') {
      await m.react(emoji)
    }
  } catch {}
}

const handler = async (m, { text, settings, usedPrefix = '.' }) => {
  if (!isLaraEnabled(m, settings)) {
    return m.reply(`🔴 Lara está desactivada aquí. Actívala con *${usedPrefix}on lara*.`)
  }
  
  const query = (text || '').trim()
  if (!query) {
    return m.reply(`🌸 *LARA | MARIN-MD*\n\nUso: *${usedPrefix}infocomando <comando>*\nEjemplo: *${usedPrefix}infocomando sticker*`)
  }
  
  await setLoading(m, '⏳')
  
  try {
    const reply = await askLara(
      `Explica el comando "${query}". Indica qué hace, cómo se usa y da ejemplos concretos. No inventes comandos.`,
      true
    )
    await m.reply(`🌸 *LARA | MARIN-MD*\n\n${reply}`)
    await setDone(m, '✅')
  } catch (err) {
    console.error('[LARA CMD]', err)
    await m.reply('❌ No pude consultar la información en este momento.')
  }
}

handler.command = /^infocomando$/i
handler.help = ['infocomando <comando>']
handler.tags = ['ai']
handler.desc = 'Explica comandos de Marin-MD con ejemplos'

handler.before = async function(m, { conn, settings }) {
  if (m.fromMe || m.isBaileys) return
  if (!isLaraEnabled(m, settings)) return
  
  const body = m.text || m.body || m.msg?.extendedTextMessage?.text || ''
  if (!body) return
  
  const botPhone = (conn.user?.id || '').split(':')[0].split('@')[0]
  const botLid = (conn.user?.lid || '').split(':')[0].split('@')[0]
  
  const mentionedList = [
    ...(Array.isArray(m.mentionedJid) ? m.mentionedJid : []),
    ...(Array.isArray(m.msg?.contextInfo?.mentionedJid) ? m.msg.contextInfo.mentionedJid : []),
    ...(Array.isArray(m.message?.extendedTextMessage?.contextInfo?.mentionedJid) ?
      m.message.extendedTextMessage.contextInfo.mentionedJid :
      [])
  ]
  
  const wasTagged =
    mentionedList.some(jid => {
      const cleanId = String(jid || '').split(':')[0].split('@')[0]
      return (botPhone && cleanId === botPhone) || (botLid && cleanId === botLid)
    }) ||
    (botPhone && body.includes(`@${botPhone}`)) ||
    (botLid && body.includes(`@${botLid}`))
  
  if (!wasTagged) return
  
  const cleanMsg = body.replace(/@\d{5,20}/g, '').trim()
  const needsCatalog = /comando|ayuda|menu|menú|usar|sirve|funciona|hacer|lista/i.test(cleanMsg)
  
  await setLoading(m, '⏳')
  
  try {
    const reply = await askLara(
      cleanMsg || 'Preséntate brevemente como Lara, la asistente de Marin-MD.',
      needsCatalog
    )
    await m.reply(`🌸 *LARA | MARIN-MD*\n\n${reply}`)
    await setDone(m, '✅')
  } catch (err) {
    console.error('[LARA MENTION]', err)
    await m.reply('❌ Lara no pudo responder ahora mismo.')
  }
}

export default handler