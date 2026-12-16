import { getJson } from '../../lib/helpers/http.js'

const SYSTEM_PROMPT = `Eres Lara, la asistente de Marin-MD. Respondes en español de forma ultra breve, directa y amable.
Si te saludan, saluda en 1 línea corta.
Si preguntan cómo hacer algo o qué comando usar, responde EXACTAMENTE con este formato corto (sin títulos #, sin saludos largos, sin listas):

<Explicación en 1 sola oración corta de cómo funciona y qué datos enviar>

Comando: *.<comando_principal>*

Uso: : *.<comando_principal> <ejemplo real con titulo y autor>*

También podés usar: *.<alias1>*, *.<alias2>*

Reglas:
- Si no hay alias, omite la línea "También podés usar".
- Nunca inventes comandos que no estén en la lista.
- No superes las 50 palabras en total.`

const getChatConfig = (m, settings) => {
  if (settings && typeof settings === 'object') return settings
  return global.db?.data?.chats?.[m.chat] || {}
}

const isLaraEnabled = (m, settings) => {
  const cfg = getChatConfig(m, settings)
  return Boolean(cfg.lara)
}

const cleanCommandNames = (rawCmd) => {
  const list = Array.isArray(rawCmd) ? rawCmd : [rawCmd]
  const clean = []
  
  for (const item of list) {
    if (!item) continue
    if (item instanceof RegExp) {
      const words = item.source
        .replace(/[\^$()?:+*\\[\]{}]/g, ' ')
        .split(/[|\s,]+/)
        .map(w => w.trim())
        .filter(w => /^[a-zA-Z0-9_-]{2,20}$/.test(w))
      clean.push(...words.slice(0, 4))
    } else {
      const str = String(item).trim()
      if (str) clean.push(str)
    }
  }
  
  return [...new Set(clean)]
}

const buildCatalog = (filterText = '') => {
  const plugins = Object.values(global.plugins || {})
  const keywords = filterText
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúñ\s]/gi, '')
    .split(/\s+/)
    .filter(w => w.length > 2)
  
  const allEntries = []
  
  for (const p of plugins) {
    if (!p || !p.command) continue
    const names = cleanCommandNames(p.command)
    if (!names.length) continue
    
    const desc = String(
        p.desc || p.description || (Array.isArray(p.help) ? p.help[0] : p.help) || ''
      )
      .replace(/[<>*#`]/g, '')
      .trim()
    
    allEntries.push({
      text: desc ? `.${names[0]} (${names.slice(1).join(', ')}): ${desc}` : `.${names[0]}`
    })
  }
  
  if (keywords.length) {
    const matched = allEntries.filter(entry =>
      keywords.some(kw => entry.text.toLowerCase().includes(kw))
    )
    if (matched.length > 0) {
      return matched.slice(0, 20).map(e => e.text).join('\n')
    }
  }
  
  return allEntries.slice(0, 30).map(e => e.text).join('\n')
}

const cleanReply = (raw = '') => {
  return String(raw)
    .replace(/^#{1,6}\s*(.+)$/gm, '*$1*')
    .replace(/^\s*\*\s*$/gm, '')
    .trim()
}

const askLara = async (promptText, catalogFilter = '') => {
  const catalog = buildCatalog(catalogFilter)
  const fullSystem = catalog ?
    `${SYSTEM_PROMPT}\n\nComandos disponibles:\n${catalog}` :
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
  
  return cleanReply(text)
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

const handler = async (m) => {}

handler.command = /(?!)/

handler.before = async function(m, { conn, settings, usedPrefix = '.' }) {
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
  
  await setLoading(m, '⏳')
  
  try {
    const reply = await askLara(
      cleanMsg ?
      `${cleanMsg} (Usa el prefijo "${usedPrefix}")` :
      'Preséntate en una sola frase corta como Lara, la asistente de Marin-MD.',
      cleanMsg
    )
    await m.reply(`🌸 *LARA | MARIN-MD*\n\n${reply}`)
    await setDone(m, '✅')
  } catch (err) {
    console.error('[LARA MENTION]', err)
    await m.reply('❌ Lara no pudo responder ahora mismo.')
  }
}

export default handler