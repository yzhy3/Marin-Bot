import { getTarget, tag } from '../../lib/simple.js'
import { normalizeJid } from '../../lib/helpers/jid.js'
import { getActiveSubs } from '../../lib/subbot.js'

const cleanJid = (m, jid) => normalizeJid(m.pn?.(jid) || jid)

let handler = async (m, { conn, text, chat }) => {
  const mainSock = global.client
  const mainJid = cleanJid(m, mainSock?.user?.id)
  if (!mainJid) return m.reply('_No pude identificar el bot principal._')

  const value = String(text || '').trim()

  if (!value || value.toLowerCase() === 'status') {
    const current = cleanJid(m, chat.primaryBot)
    if (!current) return m.reply('_No hay un bot principal seleccionado. Todos los bots pueden funcionar en este grupo._')
    return m.reply(`_Bot principal de este grupo:_ ${tag(current)}`, {
      mentions: [current]
    })
  }

  if (value.toLowerCase() === 'off' || value.toLowerCase() === 'reset') {
    chat.primaryBot = null
    return m.reply('_Listo. Se quitó la selección; todos los bots vuelven a funcionar en este grupo.__')
  }

  const rawTarget = getTarget(m, value)
  if (!rawTarget) {
    return m.reply(`_Menciona al bot que quieres dejar como principal._\n\n_Ejemplo: ${global.config.prefixes[0]}setprimary @bot_`)
  }

  const target = cleanJid(m, rawTarget)
  const activeBots = [
    mainJid,
    ...getActiveSubs().map(sock => cleanJid(m, sock.user?.id)).filter(Boolean)
  ]

  if (!activeBots.includes(target)) {
    return m.reply('_Ese número no corresponde al bot principal ni a un subbot conectado._')
  }

  chat.primaryBot = target === mainJid ? null : target
  return m.reply(`_Bot principal establecido para este grupo:_ ${tag(target)}\n_Los demás bots seguirán funcionando en los otros grupos._`, {
    mentions: [target]
  })
}

handler.command = ['setprimary']
handler.group = true
handler.owner = true

export default handler
