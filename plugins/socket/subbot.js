import { initUser } from '../../lib/database.js'
import {
  startSubBot,
  canCreateMoreSubs,
  countSubs,
  MAX_SUBS
} from '../../lib/subbot.js'

const COOLDOWN_MS = 120_000

function msToTime(ms) {
  const s = Math.ceil(ms / 1000)
  const m = Math.floor(s / 60)
  const se = s % 60
  if (m > 0) return `${m} minuto${m > 1 ? 's' : ''}, ${se} segundo${se !== 1 ? 's' : ''}`
  return `${se} segundo${se !== 1 ? 's' : ''}`
}

let handler = async (m, { conn, args, command }) => {
  const user = initUser(m.sender)
  const last = user.lastSub || 0
  const left = COOLDOWN_MS - (Date.now() - last)

  if (left > 0) {
    return m.reply(`❖ Debes esperar *${msToTime(left)}* para volver a intentar vincular un socket.`)
  }

  if (!canCreateMoreSubs()) {
    return m.reply(
      '✎ No se han encontrado espacios disponibles para registrar un `Sub-Bot`.\n' +
      `> Límite: *${countSubs()}/${MAX_SUBS}*`
    )
  }

  const isCode = /^(code|serbotcode)$/i.test(command)
  const phone = args[0]
    ? String(args[0]).replace(/\D/g, '')
    : m.sender.split('@')[0].split(':')[0]

  if (isCode && (!phone || phone.length < 8)) {
    return m.reply('- _Número inválido. Ejemplo:_ *code 50764866337*')
  }

  global.subbotFlags = global.subbotFlags || {}
  global.subbotFlags[m.sender] = true

  const rtx =
    '`✤` Vincula tu *cuenta* usando el *codigo.*\n\n' +
    '> ✥ Sigue las *instrucciones*\n\n' +
    '*›* Click en los *3 puntos*\n' +
    '*›* Toque *dispositivos vinculados*\n' +
    '*›* Vincular *nuevo dispositivo*\n' +
    '*›* Selecciona *Vincular con el número de teléfono*\n\n' +
    'ꕤ *`Importante`*\n' +
    '> ₊·( 🜸 ) ➭ Este *Código* solo funciona en el *número que lo solicito*.'

  const rtx2 =
    '`✤` Vincula tu *cuenta* usando *codigo qr.*\n\n' +
    '> ✥ Sigue las *instrucciones*\n\n' +
    '*›* Click en los *3 puntos*\n' +
    '*›* Toque *dispositivos vinculados*\n' +
    '*›* Vincular *nuevo dispositivo*\n' +
    '*›* Escanea el código *QR.*\n\n' +
    '> ₊·( 🜸 ) ➭ Recuerda que no es recomendable usar tu cuenta principal para registrar un socket.'

  try {
    await startSubBot({
      m,
      mainSock: conn,
      phone,
      isCode,
      caption: isCode ? rtx : rtx2,
      fromCommand: true
    })
    user.lastSub = Date.now()
  } catch (e) {
    delete global.subbotFlags[m.sender]
    console.error(e)
    return m.reply(`- _Error al iniciar el socket:_ ${e?.message || e}`)
  }
}

handler.command = ['code', 'qr', 'serbot', 'jadibot', 'serbotcode']
handler.tags = ['socket']
handler.help = ['qr', 'code']
handler.allowPrivate = true
handler.exp = 0

export default handler
