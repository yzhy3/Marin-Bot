import { getBotSettings, isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args, text }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const config = getBotSettings(conn)
  const value = (text || args.join(' ')).trim()

  if (!value) {
    return m.reply('- _Ingresa un enlace que empiece con http:// o https://_')
  }
  if (!/^https?:\/\//i.test(value)) {
    return m.reply('- _El enlace debe empezar con http:// o https://_')
  }

  config.link = value
  return m.reply('- _Enlace del socket actualizado._ ✅')
}

handler.command = ['setlink', 'setbotlink']
handler.tags = ['socket']
handler.help = ['setbotlink <url>']
handler.allowPrivate = true
handler.exp = 0

export default handler
