import { getBotSettings, isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args, text, usedPrefix, command }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const config = getBotSettings(conn)
  const value = (text || args.join(' ')).trim()
  if (!value) {
    return m.reply(`- _Escribe el nombre de la moneda._\n- _Ejemplo: *${usedPrefix + command} coins*_`)
  }

  config.currency = value
  return m.reply(`- _Moneda del bot cambiada a *${value}*._ ✅`)
}

handler.command = ['setbotcurrency', 'setcurrency', 'setmoneda']
handler.tags = ['socket']
handler.help = ['setbotcurrency <nombre>']
handler.allowPrivate = true
handler.exp = 0

export default handler
