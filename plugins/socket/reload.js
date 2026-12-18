import fs from 'fs'
import path from 'path'
import { jidNumber } from '../../lib/helpers/jid.js'
import { SUBS_DIR, startSubBot } from '../../lib/subbot.js'
import { isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args }) => {
  const num = jidNumber(conn.user?.id)
  const sessionPath = path.join(SUBS_DIR, num)

  if (!conn.isSubBot && !fs.existsSync(sessionPath)) {
    return m.reply('- _Este comando solo se usa desde un *sub-bot*._')
  }

  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const phone = args[0] ? String(args[0]).replace(/\D/g, '') : num
  const caption = '✤ *Sesión del bot reiniciada correctamente!*'

  await m.reply(caption)

  try {
    await startSubBot({
      m,
      mainSock: conn.mainSock || global.client,
      phone,
      isCode: false,
      fromCommand: false,
      silent: true
    })
  } catch (e) {
    console.error(e)
  }
}

handler.command = ['reload', 'reiniciarsocket']
handler.tags = ['socket']
handler.help = ['reload']
handler.allowPrivate = true
handler.exp = 0

export default handler
