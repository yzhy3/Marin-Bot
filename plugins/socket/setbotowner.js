import { getBotSettings, isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'
import { getTarget, tag } from '../../lib/simple.js'
import { normalizeJid } from '../../lib/helpers/jid.js'

let handler = async (m, { conn, args, text, usedPrefix, command }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const config = getBotSettings(conn)
  const who = getTarget(m, text) || (args[0] ? normalizeJid(args[0].replace(/\D/g, '') + '@s.whatsapp.net') : null)

  if (!who) {
    const botNum = normalizeJid(conn.user?.id)?.split('@')[0]
    return m.reply(
      `- _Menciona al nuevo dueño del socket._\n` +
      `- _Ejemplo: *${usedPrefix + command} @${botNum}*_`
    )
  }

  const anterior = config.owner
  config.owner = who

  if (anterior && String(anterior).endsWith('@s.whatsapp.net')) {
    return m.reply(
      `- _Dueño cambiado de ${tag(anterior)} a ${tag(who)}._ ✅`,
      { mentions: [anterior, who] }
    )
  }

  return m.reply(
    `- _Nuevo dueño de *${config.namebot2}*:_ ${tag(who)} ✅`,
    { mentions: [who] }
  )
}

handler.command = ['setbotowner', 'setownerbot']
handler.tags = ['socket']
handler.help = ['setbotowner @user']
handler.allowPrivate = true
handler.exp = 0

export default handler
