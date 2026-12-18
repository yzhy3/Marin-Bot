import { isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const groupId = args[0] || m.chat
  if (!String(groupId).endsWith('@g.us') && !m.isGroup) {
    return m.reply('- _Usa este comando en un grupo o pasa el ID del grupo._')
  }

  try {
    await m.reply('- _Saliendo del grupo..._')
    await conn.groupLeave(groupId)
  } catch {
    return m.reply(global.messages?.error || '- _No se pudo salir del grupo._')
  }
}

handler.command = ['leave']
handler.tags = ['socket']
handler.help = ['leave']
handler.exp = 0

export default handler
