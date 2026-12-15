import { tag, isBotJid } from '../../lib/simple.js'

const maximo = 10
const medallas = ['🥇', '🥈', '🥉']

let handler = async (m, { conn }) => {
  if (!m.isGroup) return m.reply(global.messages.group)

  const users = global.db.data.users
  const miembros = new Set(
    (m.participants || [])
      .flatMap(p => [p.id, p.jid, p.phoneNumber])
      .filter(Boolean)
      .map(j => m.pn(j))
  )

  const ranking = [...miembros]
    .filter(jid => !isBotJid(conn, jid) && users[jid]?.registered)
    .map(jid => [jid, users[jid].diamonds || 0])
    .filter(([, total]) => total > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maximo)

  if (!ranking.length) {
    return m.reply('_Nadie en este grupo tiene diamantes todavía._ 💎😹')
  }

  const lineas = ranking.map(([jid, total], i) =>
    `- _${i + 1}. *${tag(jid)}* 💎 *${total}* diamantes_ ${medallas[i] || ''}`.trimEnd()
  )

  return m.reply(
    `_Los más ricos en diamantes del grupo 💎 :_\n\n${lineas.join('\n')}`,
    { mentions: ranking.map(([jid]) => jid) }
  )
}

handler.command = ['topdiamantes', 'topdi', 'ricosdi', 'lbdi', 'rankingdi']
handler.help = ['topdiamantes']
handler.tags = ['eco']
handler.registered = true
handler.group = true

export default handler