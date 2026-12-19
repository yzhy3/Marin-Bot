import { initUser, saveDatabase } from '../../lib/database.js'
import { tag } from '../../lib/simple.js'

const handler = async (m, { conn, user, args }) => {
  if (!m.isOwner) return m.reply('_Solo el creador del bot puede utilizar este comando._')
  if (!m.isGroup) return m.reply('_Este comando solo funciona en grupos._')
  if (args[0]?.toLowerCase() !== '@todos') {
    return m.reply('_Usa: *.regalar @todos* o *.regalar @todos 5000* 🪙_')
  }

  const cantidadTexto = args[1]
  const cantidad = cantidadTexto === undefined ? user.coins : Number(cantidadTexto)

  if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
    return m.reply('_Indica una cantidad válida de monedas para repartir._')
  }

  if (cantidad > user.coins) {
    return m.reply(`_No tienes suficientes monedas. Tu saldo es de *${user.coins.toLocaleString('en-US')}* 🪙._`)
  }

  const botJid = m.pn(conn.user?.id || '')
  const participantes = m.participants || []
  const destinatarios = [...new Set(participantes
    .map(p => m.pn(p.phoneNumber || p.id || p.jid || ''))
    .filter(jid => jid && jid.includes('@') && jid !== m.sender && jid !== botJid)
  )]
    .map(jid => ({ jid, cuenta: initUser(jid) }))
    .filter(({ cuenta }) => cuenta.registered)

  if (!destinatarios.length) {
    return m.reply('_No hay miembros registrados a quienes repartir monedas._')
  }

  const porPersona = Math.floor(cantidad / destinatarios.length)
  if (porPersona < 1) {
    return m.reply(`_La cantidad es demasiado pequeña. Se necesitan al menos *${destinatarios.length}* monedas para repartir entre todos._`)
  }

  const totalRepartido = porPersona * destinatarios.length
  user.coins -= totalRepartido

  for (const { cuenta } of destinatarios) {
    cuenta.coins += porPersona
  }

  saveDatabase()

  const menciones = destinatarios.map(({ jid }) => jid)
  const lista = destinatarios.map(({ jid }) => tag(jid)).join(', ')

  return m.reply(
    `🎁 *¡REGALO PARA TODO EL GRUPO!*\n\n` +
    `👤 Participantes: *${destinatarios.length}*\n` +
    `🪙 Cada uno recibió: *${porPersona.toLocaleString('en-US')}* monedas\n` +
    `💰 Total repartido: *${totalRepartido.toLocaleString('en-US')}* monedas\n` +
    `🏦 Tu saldo restante: *${user.coins.toLocaleString('en-US')}* monedas\n\n` +
    `🎉 *Beneficiados:*\n${lista}`,
    { mentions: menciones }
  )
}

handler.command = ['regalar']
handler.help = ['regalar @todos [cantidad]']
handler.tags = ['eco']
handler.group = true
handler.registered = true
handler.exp = 0

export default handler
