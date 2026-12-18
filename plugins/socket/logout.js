import fs from 'fs'
import path from 'path'
import { jidNumber } from '../../lib/helpers/jid.js'
import { SUBS_DIR } from '../../lib/subbot.js'
import { isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn }) => {
  const num = jidNumber(conn.user?.id)
  const sessionPath = path.join(SUBS_DIR, num)

  if (!conn.isSubBot && !fs.existsSync(sessionPath)) {
    return m.reply('- _Este comando solo puede ser usado desde una instancia de Sub-Bot._')
  }

  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  try {
    await m.reply('✐ Cerrando sesión del Socket...')
    await conn.logout().catch(() => {})

    setTimeout(() => {
      try {
        if (fs.existsSync(sessionPath)) {
          fs.rmSync(sessionPath, { recursive: true, force: true })
        }
        global.conns = (global.conns || []).filter(c => String(c.userId) !== String(num))
      } catch {}
    }, 2000)
  } catch {
    return m.reply(global.messages?.error || '- _No se pudo cerrar la sesión._')
  }
}

handler.command = ['logout']
handler.tags = ['socket']
handler.help = ['logout']
handler.allowPrivate = true
handler.exp = 0

export default handler
