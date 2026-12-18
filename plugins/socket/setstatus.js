import { isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args, text, usedPrefix, command }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const status = (text || args.join(' ')).trim()
  if (!status) {
    return m.reply(`- _Escribe el nuevo estado / bio._\n- _Ejemplo: *${usedPrefix + command} Disponible*_`)
  }

  try {
    await conn.updateProfileStatus(status)
    return m.reply(`- _Estado actualizado a:_ *${status}* ✅`)
  } catch {
    return m.reply('- _No se pudo actualizar el estado._')
  }
}

handler.command = ['setstatus', 'setbio']
handler.tags = ['socket']
handler.help = ['setstatus <texto>']
handler.allowPrivate = true
handler.exp = 0

export default handler
