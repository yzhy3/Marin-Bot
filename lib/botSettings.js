import { normalizeJid } from './helpers/jid.js'

export const botDefaults = {
  self: false,
  autoread: false,
  antiprivate: false,
  anticall: true,

  namebot: global.botName || 'Marin',
  namebot2: 'Marin',
  currency: 'coins',
  link: '',
  banner: '',
  prefijo: null, // null = usa global.config.prefixes | array | 1 = noprefix
  owner: null // jid del dueño del socket
}

function applyDefaults(target, defaults) {
  for (const [key, def] of Object.entries(defaults)) {
    const value = target[key]
    const invalid = value === undefined || (def !== null && typeof def === 'object' && !Array.isArray(def) && typeof value !== typeof def)
    if (value === undefined) {
      target[key] = def !== null && typeof def === 'object' ? structuredClone(def) : def
    }
  }
  return target
}

export function getBotSettings(sockOrJid) {
  const jid = typeof sockOrJid === 'string'
    ? normalizeJid(sockOrJid)
    : normalizeJid(sockOrJid?.user?.id)
  if (!jid) throw new Error('bot jid inválido')

  global.db.data.settings ||= {}
  global.db.data.settings[jid] ||= {}
  return applyDefaults(global.db.data.settings[jid], botDefaults)
}

export function isSocketOwner(m, sock) {
  const settings = getBotSettings(sock)
  const botJid = normalizeJid(sock.user?.id)
  const botNum = botJid?.split('@')[0]
  const senderNum = String(m.sender || '').split('@')[0].split(':')[0]

  if (m.isOwner) return true
  if (m.fromMe) return true
  if (settings.owner && m.sender === settings.owner) return true
  if (senderNum && botNum && senderNum === botNum) return true
  return false
}

export function socketOnlyMsg() {
  return global.mess?.socket || '_Este comando solo puede ser ejecutado por el dueño del Socket._'
}
