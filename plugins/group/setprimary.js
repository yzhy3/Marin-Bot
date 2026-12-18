import { saveDatabase } from '../../lib/database.js'
import { normalizeJid } from '../../lib/helpers/jid.js'
import { areJidsSameUser } from '@whiskeysockets/baileys'

const cleanJid = jid => normalizeJid(String(jid || '').replace(/:\d+@/, '@'))

function getBotSockets(m) {
  const main = global.client
  const subs = (global.conns || []).filter(sock => sock?.isSubBot && sock?.user?.id)
  return [main, ...subs].filter(sock => sock?.user?.id)
}

function socketMatches(sock, jid, m) {
  const ids = [sock?.user?.id, sock?.user?.lid].filter(Boolean)
  const candidates = [jid, m.pn ? m.pn(jid) : jid].filter(Boolean)
  return ids.some(id => candidates.some(candidate => {
    try { return areJidsSameUser(id, candidate) } catch {
      return cleanJid(id) === cleanJid(candidate)
    }
  }))
}

const handler = async (m) => {
  if (!m.isGroup) return m.reply('_Este comando solo puede utilizarse en grupos._')

  const targetRaw = m.mentionedJid?.[0] || m.quoted?.sender
  if (!targetRaw) {
    return m.reply('_Menciona al bot que quieres establecer como principal o responde a uno de sus mensajes._')
  }

  const who = cleanJid(m.pn ? m.pn(targetRaw) : targetRaw)
  const bots = getBotSockets(m)
  const selected = bots.find(sock => socketMatches(sock, who, m))

  if (!selected) {
    return m.reply('✿ _El usuario mencionado no es el bot principal ni un Sub-Bot conectado._')
  }

  const isParticipant = (m.participants || []).some(participant =>
    [participant.id, participant.jid, participant.phoneNumber, participant.lid]
      .filter(Boolean)
      .some(jid => cleanJid(m.pn ? m.pn(jid) : jid) === who)
  )

  if (!isParticipant) {
    return m.reply('《✧》 _El bot seleccionado no está presente en este grupo._')
  }

  const chat = global.db.data.chats[m.chat]
  if (cleanJid(chat.primaryBot || global.client?.user?.id) === who) {
    return m.reply(`✎ @${who.split('@')[0]} ya es el bot principal de este grupo.`, {
      mentions: [who]
    })
  }

  chat.primaryBot = who
  saveDatabase()

  return m.reply(
    `✐ Se ha establecido a @${who.split('@')[0]} como bot primario de este grupo.\n> Ahora solamente este bot ejecutará los comandos del grupo.`,
    { mentions: [who] }
  )
}

handler.command = ['setprimary']
handler.group = true
handler.admin = true
handler.exp = 0

export default handler
