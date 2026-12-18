import fs from 'fs'
import os from 'os'

const HOST_IMAGE_URL = 'https://boxmineworld.com/images/Logo.png'
const HOST_LOCK_MS = 8_000

const formatUptime = seconds => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  return `${hours}h ${minutes}m ${secs}s`
}

const getMemoryLimit = () => {
  for (const file of [
    '/sys/fs/cgroup/memory.max',
    '/sys/fs/cgroup/memory/memory.limit_in_bytes'
  ]) {
    try {
      if (!fs.existsSync(file)) continue
      const value = fs.readFileSync(file, 'utf8').trim()
      if (!value || value === 'max') continue
      const bytes = Number(value)
      if (Number.isFinite(bytes) && bytes > 0 && bytes < os.totalmem() * 0.99) {
        return bytes
      }
    } catch {}
  }
  return null
}

const handler = async (m, { conn }) => {
  // Reserva el comando antes de cualquier operación asíncrona.
  // La reserva global evita que los demás sockets contesten el mismo comando.
  global.hostReplies ||= new Map()

  const chat = m.chat || m.key?.remoteJid || ''
  const sender = m.key?.participant || m.sender || ''
  const lock = `${chat}:${sender}:host`
  const now = Date.now()

  if ((global.hostReplies.get(lock) || 0) > now) return

  global.hostReplies.set(lock, now + HOST_LOCK_MS)
  setTimeout(() => {
    if (global.hostReplies?.get(lock) <= Date.now()) {
      global.hostReplies.delete(lock)
    }
  }, HOST_LOCK_MS + 100).unref?.()

  const rss = process.memoryUsage().rss
  const limit = getMemoryLimit()
  const used = Math.round(rss / 1024 / 1024)
  const total = Math.round((limit || os.totalmem()) / 1024 / 1024)
  const memory = limit ? `${used} MB / ${total} MB` : `${used} MB (RSS)`
  const cpu = os.cpus()?.[0]?.model || 'CPU del servidor'

  const caption = [
    '*HOST BOXMINEWORLD*',
    '',
    '• *Host:* BoxMine',
    `• *Sistema:* ${os.platform()} (${os.arch()})`,
    `• *CPU:* ${cpu}`,
    `• *RAM:* ${memory}`,
    `• *Uptime:* ${formatUptime(process.uptime())}`,
    '',
    '*Enlaces importantes:*',
    '• *Registro:* https://dash.boxmineworld.com/register?ref=ineXjLn1',
    '• *Discord:* https://discord.com/invite/boxmine-world-host-bot-651776838976143392',
    '• *Instagram:* https://www.instagram.com/boxmineworld'
  ].join('\n')

  try {
    await conn.sendMessage(m.chat, {
      image: { url: HOST_IMAGE_URL },
      caption
    }, { quoted: m })
  } catch (error) {
    console.error('[HOST] No se pudo enviar la imagen:', error?.message || error)
    await m.reply(caption).catch(() => {})
  }
}

handler.command = /^(host|boxmine|boxmineworld|infohost|patrocinador)$/i
handler.help = ['host']
handler.tags = ['host']
handler.registered = true

export default handler
