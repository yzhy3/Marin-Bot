import { rolesByLevel, getRole } from '../../lib/level.js'
import { caja } from '../../lib/helpers/caja.js'

let handler = async (m, { user }) => {
  const rolActual = getRole(user.level)
  if (user.role !== rolActual) user.role = rolActual
  
  const lineas = rolesByLevel.map(({ level, role }) =>
    ` _*${role}*_ → _nivel ${level}_${rolActual === role ? ' 👈' : ''}`)
  
  return m.reply(`${caja(' 🏷️ *「 ROLES 」* 🏷️', lineas)}\n- _Tu rol: *${rolActual}* (nivel *${user.level}*)._ 👤`)
}

handler.command = ['roles', 'rangos']
handler.help = ['rangos']
handler.tags = ['eco']
handler.exp = 0

export default handler