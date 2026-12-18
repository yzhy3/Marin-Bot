import { getBotSettings, isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args, usedPrefix, command }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const config = getBotSettings(conn)
  const estado = !!config.self
  const arg = (args[0] || '').toLowerCase()

  if (['enable', 'on', 'activar'].includes(arg)) {
    if (estado) return m.reply('- _El modo *Self* ya estaba activado._')
    config.self = true
    return m.reply('- _Modo *Self* activado._ ✅\n- _Solo el dueño del socket / owner puede usarlo._')
  }

  if (['disable', 'off', 'desactivar'].includes(arg)) {
    if (!estado) return m.reply('- _El modo *Self* ya estaba desactivado._')
    config.self = false
    return m.reply('- _Modo *Self* desactivado._ ✅')
  }

  return m.reply(
    `*☆ Self*\n` +
    `➮ Estado › ${estado ? '✓ Activado' : '✗ Desactivado'}\n\n` +
    `● Activar › *${usedPrefix + command} enable*\n` +
    `● Desactivar › *${usedPrefix + command} disable*`
  )
}

handler.command = ['self']
handler.tags = ['socket']
handler.help = ['self on/off']
handler.allowPrivate = true
handler.exp = 0

export default handler
