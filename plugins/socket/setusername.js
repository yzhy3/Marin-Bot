import { isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args, text, usedPrefix, command }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const name = (text || args.join(' ')).trim()
  if (!name) {
    return m.reply(`- _Escribe el nombre de usuario de WhatsApp._\n- _Ejemplo: *${usedPrefix + command} Marin Bot*_`)
  }

  try {
    await conn.updateProfileName(name)
    return m.reply(`- _Nombre de WhatsApp actualizado a:_ *${name}* ✅`)
  } catch {
    return m.reply('- _No se pudo actualizar el nombre._')
  }
}

handler.command = ['setusername']
handler.tags = ['socket']
handler.help = ['setusername <nombre>']
handler.allowPrivate = true
handler.exp = 0

export default handler
