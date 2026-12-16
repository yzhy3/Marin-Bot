import { caja } from '../../lib/helpers/caja.js'

let handler = async (m, { conn, args, command, usedPrefix, participants }) => {
  const now = new Date()
  const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) // Últimos 7 días

  // Si se ejecuta en un grupo, filtra solo a los miembros de ese grupo. Si es privado, toma todos.
  const groupJids = m.isGroup ? new Set(participants.map(p => p.id)) : null

  const ranking = Object.entries(global.db.data.users || {})
    .filter(([jid]) => !groupJids || groupJids.has(jid))
    .map(([jid, user]) => {
      const stats = user.stats || {}
      const days = Object.entries(stats).filter(([date]) => new Date(`${date}T12:00:00`) >= cutoff)

      const totalMsgs = days.reduce((acc, [, d]) => acc + (d.msgs || 0), 0)
      const totalCmds = days.reduce((acc, [, d]) => acc + (d.cmds || 0), 0)

      return {
        jid,
        name: user.name || jid.split('@')[0],
        totalMsgs,
        totalCmds
      }
    })
    .filter(u => u.totalMsgs > 0)
    .sort((a, b) => b.totalMsgs - a.totalMsgs)

  if (ranking.length === 0) {
    return m.reply('_No hay actividad registrada en los últimos 7 días._')
  }

  const page = parseInt(args[0]) || 1
  const perPage = 10
  const totalPages = Math.ceil(ranking.length / perPage)

  if (page < 1 || page > totalPages) {
    return m.reply(`_Página inválida. Solo hay *${totalPages}* páginas disponibles._`)
  }

  const start = (page - 1) * perPage
  const pageRanking = ranking.slice(start, start + perPage)

  const lineas = []

  for (let i = 0; i < pageRanking.length; i++) {
    const u = pageRanking[i]
    const pos = start + i + 1
    // Medallas para el top 3
    const medalla = pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : `*${pos}.*`
    
    lineas.push(`${medalla} *${u.name}* (@${u.jid.split('@')[0]})`)
    lineas.push(`   » Mensajes: \`${u.totalMsgs}\` | Comandos: \`${u.totalCmds}\``)
  }

  const cuerpo = caja(' 🏆 *「 TOP MENSAJES (7 DÍAS) 」* 🏆 ', lineas)
  const pie = page < totalPages
    ? `\n- _Página *${page}* de *${totalPages}* • Usa *${usedPrefix}${command} ${page + 1}* para ver más._`
    : `\n- _Página *${page}* de *${totalPages}*_`

  return conn.sendMessage(
    m.chat,
    {
      text: `${cuerpo}${pie}`,
      mentions: pageRanking.map(u => u.jid)
    },
    { quoted: m }
  )
}

handler.command = /^(topcount|topmensajes|topmsgcount|topmessages)$/i
handler.help = ['topmensajes']
handler.tags = ['eco', 'info']

export default handler