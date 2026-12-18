import fs from 'fs'
import os from 'os'

const HOST_IMAGE_URL = 'https://boxmineworld.com/images/Logo.png'

const formatUptime = (seconds) => {
  const hrs = Math.floor(seconds / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)
  return `${hrs}h ${mins}m ${secs}s`
}

const getContainerMemoryLimitBytes = () => {
  const paths = [
    '/sys/fs/cgroup/memory.max',
    '/sys/fs/cgroup/memory/memory.limit_in_bytes'
  ]

  for (const p of paths) {
    try {
      if (!fs.existsSync(p)) continue
      const raw = fs.readFileSync(p, 'utf8').trim()
      if (!raw || raw === 'max') continue
      const val = Number(raw)
      // En cgroups v1 a veces reporta un número gigante cuando no hay límite real
      if (Number.isFinite(val) && val > 0 && val < os.totalmem() * 0.99) {
        return val
      }
    } catch {}
  }

  return null
}

const HOST_COOLDOWN_MS = 10_000

let handler = async (m, { conn }) => {
  // Bloqueo compartido entre el bot principal y todos los sub-bots.
  // Se usan chat + remitente + comando porque algunos sockets pueden recibir
  // el mismo mensaje con IDs distintos.
  global.hostCommandCooldowns ||= new Map()
  const chatId = m.chat || m.key?.remoteJid || ''
  const senderId = m.key?.participant || m.sender || ''
  const messageId = m.key?.id || ''
  const commandKey = `host:${chatId}:${senderId}:host`
  const messageKey = messageId ? `host:${messageId}` : ''
  const now = Date.now()

  if (
    (global.hostCommandCooldowns.get(commandKey) || 0) > now ||
    (messageKey && (global.hostCommandCooldowns.get(messageKey) || 0) > now)
  ) return

  const expiresAt = now + HOST_COOLDOWN_MS
  global.hostCommandCooldowns.set(commandKey, expiresAt)
  if (messageKey) global.hostCommandCooldowns.set(messageKey, expiresAt)

  setTimeout(() => {
    if (global.hostCommandCooldowns?.get(commandKey) === expiresAt) {
      global.hostCommandCooldowns.delete(commandKey)
    }
    if (messageKey && global.hostCommandCooldowns?.get(messageKey) === expiresAt) {
      global.hostCommandCooldowns.delete(messageKey)
    }
  }, HOST_COOLDOWN_MS).unref?.()
  const rssBytes = process.memoryUsage().rss
  const limitBytes = getContainerMemoryLimitBytes()

  const usedMemMB = Math.round(rssBytes / 1024 / 1024)
  const totalMemMB = limitBytes
    ? Math.round(limitBytes / 1024 / 1024)
    : Math.round(os.totalmem() / 1024 / 1024)

  const memLabel = limitBytes ? `${usedMemMB} MB / ${totalMemMB} MB` : `${usedMemMB} MB (RSS)`
  const cpuModel = os.cpus()?.[0]?.model || 'CPU del servidor'
  const botUptime = formatUptime(process.uptime())

  const caption = [
    `*HOST BOXMINEWORLD*`,
    ``,
    `• *Host:* BoxMine`,
    `• *Sistema:* ${os.platform()} (${os.arch()})`,
    `• *CPU:* ${cpuModel}`,
    `• *RAM:* ${memLabel}`,
    `• *Uptime:* ${botUptime}`,
    ``,
    `*Enlaces importantes:*`,
    `• *Registro:* https://dash.boxmineworld.com/register?ref=ineXjLn1`,
    `• *Discord:* https://discord.com/invite/boxmine-world-host-bot-651776838976143392`,
    `• *Instagram:* https://www.instagram.com/boxmineworld`
  ].join('\n')

  try {
    await conn.sendMessage(
      m.chat,
      {
        image: { url: HOST_IMAGE_URL },
        caption
      },
      { quoted: m }
    )
  } catch (e) {
    console.error('❌ Error enviando imagen de BoxMineWorld:', e)
    await m.reply(caption)
  }
}

handler.command = /^(host|boxmine|boxmineworld|infohost|patrocinador)$/i
handler.help = ['host']
handler.tags = ['host']
handler.registered = true

export default handler