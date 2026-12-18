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

const HOST_COOLDOWN_MS = 15_000

let handler = async (m, { conn }) => {
  // Todos los sockets comparten el mismo bloqueo para que un mensaje sincronizado
  // no genere una respuesta por cada sub-bot.
  global.hostCommandCooldowns ||= new Map()
  const messageId = m.key?.id
  const chatId = m.chat || m.key?.remoteJid || ''
  const senderId = m.sender || m.key?.participant || ''
  const cooldownKey = messageId
    ? `host:${messageId}`
    : `host:${chatId}:${senderId}`
  const now = Date.now()
  const lastRun = global.hostCommandCooldowns.get(cooldownKey) || 0
  if (now - lastRun < HOST_COOLDOWN_MS) return
  global.hostCommandCooldowns.set(cooldownKey, now)
  setTimeout(() => global.hostCommandCooldowns?.delete(cooldownKey), HOST_COOLDOWN_MS).unref?.()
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