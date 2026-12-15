import { getTarget, tag } from '../../lib/simple.js'
import { cuentaDe } from '../../lib/database.js'
import { caja } from '../../lib/helpers/caja.js'

const cfg = {
  minimo: 5, // Mínimo de diamantes para transferir
  comision: 0.12, // 12% de comisión
  maximo: 100 // Máximo por transferencia (opcional)
}

let handler = async (m, { user, args, usedPrefix, command }) => {
  if (args[0] === undefined) {
    return m.reply(`_Usa *${usedPrefix}${command} <cantidad> @usuario* para transferir diamantes._ 💎\n\n_Comisión: *${cfg.comision * 100}%*\nMínimo: *${cfg.minimo}* diamantes\nMáximo: *${cfg.maximo}* diamantes_`)
  }
  
  const cantidad = Number(args[0])
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    return m.reply(`_Ingresa una cantidad válida de diamantes._`)
  }
  
  if (cantidad < cfg.minimo) {
    return m.reply(`_La cantidad mínima para transferir es de *${cfg.minimo}* diamantes._ 💎`)
  }
  
  if (cantidad > cfg.maximo) {
    return m.reply(`_La cantidad máxima por transferencia es de *${cfg.maximo}* diamantes._ 💎`)
  }
  
  const target = m.pn(getTarget(m, ''))
  if (!target) {
    return m.reply('_Menciona a un usuario o responde a su mensaje para transferirle diamantes._')
  }
  
  if (target === m.sender) {
    return m.reply('_No puedes transferirte diamantes a ti mismo._ 😹')
  }
  
  const targetUser = cuentaDe(target)
  if (!targetUser || !targetUser.registered) {
    return m.reply(`_*${tag(target)}* no está registrado, no puedes transferirle._`, { mentions: [target] })
  }
  
  const comision = Math.ceil(cantidad * cfg.comision)
  const totalDescontar = cantidad + comision
  
  if (user.diamonds < totalDescontar) {
    return m.reply(`_No tienes suficientes diamantes._\n_Necesitas *${totalDescontar}* (incluyendo *${comision}* de comisión)._\n_Tu saldo actual: *${user.diamonds}* diamantes._ 💎`)
  }
  
  user.diamonds -= totalDescontar
  targetUser.diamonds += cantidad
  
  const texto = caja(' ✅ *「 TRANSFER DIAMANTES 」* ✅ ', [
    ` _Enviaste: *${cantidad}* diamantes._ 💎`,
    ` _Comisión: *${comision}* diamantes._ 🤖`,
    ` _Saldo de *${tag(m.sender)}*: *${user.diamonds}* diamantes._`,
    ` _Saldo de *${tag(target)}*: *${targetUser.diamonds}* diamantes._`
  ])
  
  return m.reply(texto, { mentions: [m.sender, target] })
}

handler.command = ['transferdi', 'transfdi', 'dar diamantes', 'dardi', 'paydi']
handler.help = ['transferdi']
handler.tags = ['eco']
handler.group = true
handler.registered = true
handler.exp = 0

export default handler