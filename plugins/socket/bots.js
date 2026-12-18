import { getActiveSubs, listSubFolders, countSubs, MAX_SUBS } from '../../lib/subbot.js'
import { getBotSettings } from '../../lib/botSettings.js'
import { normalizeJid } from '../../lib/helpers/jid.js'
import { tag } from '../../lib/simple.js'

let handler = async (m, { conn }) => {
  const mainJid = normalizeJid(conn.user?.id)
  const mainSettings = getBotSettings(mainJid)
  const active = getActiveSubs()
  const folders = listSubFolders()
  const totalSessions = countSubs()

  let inGroup = 0
  const mentioned = []
  const linesSub = []

  if (m.isGroup) {
    const meta = await conn.groupMetadata(m.chat).catch(() => null)
    const parts = (meta?.participants || []).map(p =>
      normalizeJid(p.phoneNumber || p.jid || p.id)
    ).filter(Boolean)

    if (parts.includes(mainJid)) {
      inGroup++
      mentioned.push(mainJid)
    }

    for (const s of active) {
      const jid = normalizeJid(s.user?.id)
      if (jid && parts.includes(jid)) {
        inGroup++
        mentioned.push(jid)
        const st = getBotSettings(s)
        linesSub.push(`- [Sub *${st.namebot2 || 'Bot'}*] › ${tag(jid)}`)
      }
    }
  } else {
    for (const s of active) {
      const jid = normalizeJid(s.user?.id)
      if (!jid) continue
      mentioned.push(jid)
      const st = getBotSettings(s)
      linesSub.push(`- [Sub *${st.namebot2 || 'Bot'}*] › ${tag(jid)}`)
    }
  }

  const offline = folders.filter(
    id => !active.some(s => String(s.userId) === String(id))
  )

  let message = `ꕥ Números de Sockets activos *(${1 + totalSessions})*\n\n`
  message += `ੈ❖‧₊˚ Principales › *1*\n`
  message += `ੈ✿‧₊˚ Subs › *${totalSessions}* (máx ${MAX_SUBS})\n`
  message += `➭ Conectados ahora › *${active.length}*\n`
  if (m.isGroup) message += `➭ Bots en el grupo › *${inGroup}*\n`
  message += `\n- [Owner *${mainSettings.namebot2 || global.botName || 'Bot'}*] › ${tag(mainJid)}\n`

  if (linesSub.length) {
    message += linesSub.join('\n') + '\n'
  }

  if (offline.length) {
    message += `\nSesiones guardadas sin conectar:\n`
    message += offline.map(id => `- ${id}`).join('\n')
  }

  return m.reply(message, { mentions: [...new Set(mentioned.filter(Boolean))] })
}

handler.command = ['bots', 'sockets']
handler.tags = ['socket']
handler.help = ['bots']
handler.allowPrivate = true
handler.exp = 0

export default handler
