import { initUser } from '../../lib/database.js'
import { caja } from '../../lib/helpers/caja.js'

let handler = async (m, { conn }) => {

  const who = m.mentionedJid?.[0] || m.quoted?.sender || m.sender


  const user = global.db.data.users[who]
  if (!user) {
    return m.reply('_El usuario mencionado no está registrado en la base de datos._')
  }

  user.stats = user.stats || {}

  const now = new Date()
  const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const days = Object.entries(user.stats)
    .filter(([date]) => new Date(`${date}T12:00:00`) >= cutoff)
    .sort((a, b) => new Date(b[0]) - new Date(a[0]))

  const totalMsgs = days.reduce((acc, [, d]) => acc + (d.msgs || 0), 0)
  const totalCmds = days.reduce((acc, [, d]) => acc + (d.cmds || 0), 0)

  const lineas = [
    ` _Usuario:_ @${who.split('@')[0]}`,
    ` _Total (30 días):_ *${totalMsgs}* mensajes | *${totalCmds}* cmds`
  ]

  if (days.length > 0) {
    lineas.push('────────────────────')
    for (const [date, d] of days) {
      const fecha = new Date(`${date}T12:00:00`).toLocaleDateString('es-CO', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'America/Bogota'
      })
      lineas.push(` *${fecha}:* \`${d.msgs || 0}\` msgs • \`${d.cmds || 0}\` cmds`)
    }
  } else {
    lineas.push('_Sin actividad registrada en los últimos 30 días._')
  }

  const report = caja(' 📊 *「 CONTADOR DE MENSAJES 」* 📊 ', lineas)

  return conn.sendMessage(
    m.chat,
    { text: report, mentions: [who] },
    { quoted: m }
  )
}


handler.before = async function (m) {
  if (m.fromMe || !m.sender) return false


  const user = initUser(m.sender)
  user.stats = user.stats || {}


  const today = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Bogota'
  })

  if (!user.stats[today]) {
    user.stats[today] = { msgs: 0, cmds: 0 }
  }


  user.stats[today].msgs += 1


  const body = (m.text || '').trim()
  const isCommand = global.config.prefixes.some(p => body.startsWith(p) && body.length > p.length)
  
  if (isCommand) {
    user.stats[today].cmds += 1
  }

  return false
}

handler.command = /^(count|mensajes|messages|msgcount)$/i
handler.help = ['mensajes', 'count']
handler.tags = ['info']

export default handler