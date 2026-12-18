import { getBotSettings, isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args, text, usedPrefix, command }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const config = getBotSettings(conn)
  const value = (text || args.join(' ')).trim()

  if (!value) {
    return m.reply(
      `- _Formato:_ *${usedPrefix + command} NombreCorto / Nombre Largo*\n` +
      `- _Ejemplo:_ *${usedPrefix + command} Marin / Marin Kitagawa*`
    )
  }

  const formatted = value.replace(/\s*\/\s*/g, '/')
  let [shortName, longName] = formatted.includes('/') ? formatted.split('/') : [value, value]
  shortName = (shortName || '').trim()
  longName = (longName || '').trim()

  if (!shortName || !longName) {
    return m.reply('- _Usa el formato: Nombre Corto / Nombre Largo_')
  }
  if (/\s/.test(shortName)) {
    return m.reply('- _El nombre corto no puede tener espacios._')
  }

  config.namebot2 = shortName
  config.namebot = longName

  return m.reply(
    `- _Nombre del bot actualizado._ ✅\n` +
    `> Corto: *${shortName}*\n` +
    `> Largo: *${longName}*`
  )
}

handler.command = ['setbotname']
handler.tags = ['socket']
handler.help = ['setbotname Corto / Largo']
handler.allowPrivate = true
handler.exp = 0

export default handler
