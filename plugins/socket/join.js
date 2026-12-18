import { getBotSettings, isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args, usedPrefix, command }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const config = getBotSettings(conn)
  if (!args[0]) {
    return m.reply(`- _Ingresa el enlace del grupo._\n- _Ejemplo: *${usedPrefix + command} https://chat.whatsapp.com/XXXX*_`)
  }

  const linkRegex = /chat\.whatsapp\.com\/([0-9A-Za-z]{20,24})/i
  const match = args[0].match(linkRegex)
  if (!match?.[1]) {
    return m.reply('- _El enlace no es válido o está incompleto._')
  }

  try {
    await conn.groupAcceptInvite(match[1])
    return m.reply(`- _*${config.namebot || config.namebot2}* se unió al grupo._ ✅`)
  } catch (e) {
    const err = String(e?.message || e)
    if (err.includes('not-authorized') || err.includes('requires-admin')) {
      return m.reply('- _La unión requiere aprobación de un administrador._')
    }
    if (err.includes('not-in-group') || err.includes('removed')) {
      return m.reply('- _No se pudo unir: el bot fue eliminado recientemente._')
    }
    return m.reply('- _No se pudo unir al grupo. Revisa el enlace o los permisos._')
  }
}

handler.command = ['join', 'unir']
handler.tags = ['socket']
handler.help = ['join <link>']
handler.allowPrivate = true
handler.exp = 0

export default handler
