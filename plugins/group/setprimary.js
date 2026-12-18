import { saveDatabase, initChat } from '../../lib/database.js'
import { normalizeJid } from '../../lib/helpers/jid.js'
import { areJidsSameUser } from '@whiskeysockets/baileys'

const normalize = jid => normalizeJid(String(jid || '').replace(/:\d+@/, '@'))

function sameJid(a, b, m) {
  if (!a || !b) return false

  const candidatesA = [a, m?.pn?.(a)].filter(Boolean).map(normalize)
  const candidatesB = [b, m?.pn?.(b)].filter(Boolean).map(normalize)

  return candidatesA.some(left => candidatesB.some(right => {
    try {
      return areJidsSameUser(left, right)
    } catch {
      return left === right
    }
  }))
}

function getConnectedBots() {
  const sockets = [
    global.client,
    ...(global.conns || [])
  ]

  const unique = new Set()
  return sockets.filter(sock => {
    if (!sock?.user?.id) return false
    if (sock !== global.client && !sock.isSubBot) return false

    const key = normalize(sock.user.id)
    if (unique.has(key)) return false
    unique.add(key)
    return true
  })
}

function getTarget(m) {
  const mentioned = m.mentionedJid?.[0]
  if (mentioned) return mentioned

  const quoted = m.quoted?.sender
  if (quoted) return quoted

  const number = String(m.text || '').trim().replace(/^\S+\s*/, '').replace(/[^0-9]/g, '')
  if (number.length >= 8 && number.length <= 15) {
    return number + '@s.whatsapp.net'
  }

  return null
}

function socketIsInGroup(sock, participants, m) {
  const socketIds = [sock.user?.id, sock.user?.lid].filter(Boolean)

  return participants.some(participant => {
    const participantIds = [
      participant.id,
      participant.jid,
      participant.phoneNumber,
      participant.lid
    ].filter(Boolean)

    return socketIds.some(socketId =>
      participantIds.some(participantId => sameJid(socketId, participantId, m))
    )
  })
}

const handler = async (m, { chat: currentChat } = {}) => {
  if (!m.isGroup) {
    return m.reply('_Este comando solo puede utilizarse en grupos._')
  }

  const target = getTarget(m)
  if (!target) {
    return m.reply(
      '_Menciona al bot que quieres establecer como principal, responde a uno de sus mensajes o escribe su número._'
    )
  }

  const participants = Array.isArray(m.participants) ? m.participants : []
  const bots = getConnectedBots()

  const selected = bots.find(sock =>
    [sock.user.id, sock.user.lid].filter(Boolean)
      .some(id => sameJid(id, target, m))
  )

  if (!selected) {
    return m.reply(
      '_No encontré ese bot entre el bot principal y los Sub-Bots conectados. Verifica que esté conectado._'
    )
  }

  if (!socketIsInGroup(selected, participants, m)) {
    return m.reply('_Ese bot no aparece como participante de este grupo._')
  }

  const chat = currentChat || initChat(m.chat)
  const selectedId = normalize(selected.user.id)

  const current = bots.find(sock =>
    [sock.user.id, sock.user.lid].filter(Boolean)
      .some(id => sameJid(id, chat.primaryBot || global.client?.user?.id, m))
  )

  if (current === selected) {
    return m.reply('_Ese bot ya es el principal de este grupo._')
  }

  // Guardar la identidad del socket seleccionado solo en este grupo.
  chat.primaryBot = selectedId
  saveDatabase()

  const botName = selected.user.name || selected.user.id.split('@')[0]
  return m.reply(
    `_Listo. @${selectedId.split('@')[0]} ahora es el bot principal de este grupo._\n\n> Los demás bots seguirán funcionando en sus propios grupos.`,
    { mentions: [selectedId] }
  )
}

handler.command = ['setprimary']
handler.group = true
handler.admin = true
handler.exp = 0

export default handler
