import makeWASocket, {
  Browsers,
  makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion,
  DisconnectReason,
  useMultiFileAuthState
} from '@whiskeysockets/baileys'
import pino from 'pino'
import fs from 'fs'
import path from 'path'
import chalk from 'chalk'
import { fileURLToPath } from 'url'
import { handler } from '../handler.js'
import { normalizeJid } from './helpers/jid.js'
import { initSettings } from './database.js'
import { cachedGroupMetadata, updateGroupParticipants, updateGroupInfo } from './permissions.js'
import welcomeEvent from './events/welcome.js'
import { detectParticipants, detectGroup, detectStub } from './events/detect.js'
import { antideleteEvent } from './events/antidelete.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
export const SUBS_DIR = path.join(ROOT, 'sessions', 'subs')

if (!global.conns) global.conns = []
if (!global.subbotFlags) global.subbotFlags = {}

const logger = pino({ level: 'silent' })
const reintentos = {}
const reconnectTimers = new Map()
const manualStops = new Set()

const MAX_SUBS = 20
const clean = (jid = '') => String(jid).replace(/:\d+/, '').split('@')[0].replace(/\D/g, '')

export function ensureSubsDir() {
  fs.mkdirSync(SUBS_DIR, { recursive: true })
}

export function listSubFolders() {
  ensureSubsDir()
  return fs
    .readdirSync(SUBS_DIR)
    .filter(dir => fs.existsSync(path.join(SUBS_DIR, dir, 'creds.json')))
}

export function countSubs() {
  return listSubFolders().length
}

export function getActiveSubs() {
  return (global.conns || []).filter(c => c?.user?.id && c.isSubBot)
}

function removeFromConns(userId) {
  const id = clean(userId)
  global.conns = (global.conns || []).filter(c => clean(c.userId || c.user?.id) !== id)
}

/**
 * Inicia o restaura un sub-bot.
 * @param {object} opts
 * @param {object} [opts.m] mensaje original (para code/qr)
 * @param {object} opts.mainSock socket principal
 * @param {string} opts.phone nÃºmero sin @
 * @param {boolean} [opts.isCode] pairing code
 * @param {string} [opts.caption] texto de ayuda
 * @param {boolean} [opts.fromCommand] vino de comando
 * @param {boolean} [opts.silent] no avisar al conectar
 */
export async function startSubBot({
  m,
  mainSock,
  phone,
  isCode = false,
  caption = '',
  fromCommand = false,
  silent = false,
  webRequest = null
} = {}) {
  const id = clean(phone || m?.sender)
  if (!id) throw new Error('NÃºmero invÃ¡lido para sub-bot')

  // Una nueva vinculación/restauración explícita vuelve a habilitar la sesión.
  manualStops.delete(id)
  const pendingReconnect = reconnectTimers.get(id)
  if (pendingReconnect) clearTimeout(pendingReconnect)
  reconnectTimers.delete(id)

  ensureSubsDir()
  const sessionFolder = path.join(SUBS_DIR, id)

  // Evitar duplicados en memoria
  const existing = getActiveSubs().find(c =>
    clean(c.userId || c.user?.id) === id || path.basename(c.sessionFolder || '') === id
  )
  if (existing && existing.user?.id) {
    if (fromCommand && m) {
      await m.reply(`- _Ese nÃºmero ya tiene un socket activo:_ @${id}`, { mentions: [`${id}@s.whatsapp.net`] })
    }
    return existing
  }

  const { state, saveCreds } = await useMultiFileAuthState(sessionFolder)
  const { version } = await fetchLatestBaileysVersion()

  const sock = makeWASocket({
    version,
    logger,
    printQRInTerminal: false,
    browser: Browsers.macOS('Chrome'),
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger)
    },
    shouldIgnoreJid: jid => jid?.endsWith('@broadcast'),
    markOnlineOnConnect: false,
    generateHighQualityLinkPreview: true,
    syncFullHistory: false,
    keepAliveIntervalMs: 30_000,
    cachedGroupMetadata: cachedGroupMetadata(() => sock)
  })

  sock.isSubBot = true
  sock.isInit = false
  sock.sessionFolder = sessionFolder
  sock.userId = id
  sock.commandTriggered = fromCommand
  sock.triggerSender = m?.sender
  sock.triggerChatId = m?.chat
  sock.triggerIsCode = isCode
  sock.mainSock = mainSock
  sock.webRequest = webRequest

  sock.ev.on('creds.update', saveCreds)

  let bootTime = Date.now()
  let botReady = false

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (!botReady) return
    if (type !== 'notify') return
    for (const raw of messages) {
      try {
        if (raw.messageStubType) detectStub(sock, raw)
        if (!raw?.message || raw.key?.remoteJid === 'status@broadcast') continue
        if ((raw.messageTimestamp * 1000) < bootTime - 15_000) continue
        await handler(sock, raw)
      } catch (e) {
        console.error(chalk.red('[SubBot handler]'), e?.message || e)
      }
    }
  })

  sock.ev.on('messages.update', updates => antideleteEvent(sock, updates).catch(() => {}))

  sock.ev.on('group-participants.update', async update => {
    updateGroupParticipants(update)
    await welcomeEvent(sock, update).catch(() => {})
    await detectParticipants(sock, update).catch(() => {})
  })

  sock.ev.on('groups.update', async updates => {
    for (const update of updates) {
      if (update.id) updateGroupInfo(update)
      await detectGroup(sock, update).catch(() => {})
    }
  })

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr, isNewLogin }) => {
    if (isNewLogin) sock.isInit = false

    // Pairing requested from the web control panel
    if (qr && webRequest && webRequest.status !== 'error') {
      try {
        if (isCode) {
          let codeGen = await sock.requestPairingCode(id)
          codeGen = codeGen.match(/.{1,4}/g)?.join('-') || codeGen
          webRequest.code = codeGen
        } else {
          const QRCode = (await import('qrcode')).default
          webRequest.qr = await QRCode.toDataURL(qr, { margin: 2, width: 280 })
        }
        webRequest.status = 'waiting'
      } catch (err) {
        webRequest.status = 'error'
        webRequest.error = err?.message || 'No se pudo generar el vínculo'
        console.error(chalk.red('[SubBot web pairing]'), err?.message || err)
      }
    }

    // Pairing code
    if (qr && isCode && fromCommand && global.subbotFlags[sock.triggerSender]) {
      try {
        let codeGen = await sock.requestPairingCode(id)
        codeGen = codeGen.match(/.{1,4}/g)?.join('-') || codeGen
        if (m && caption) await m.reply(caption)
        if (m) {
          const codeMsg = await m.reply(`*${codeGen}*`)
          setTimeout(() => {
            mainSock?.sendMessage(m.chat, { delete: codeMsg.key }).catch(() => {})
          }, 60_000)
        }
        delete global.subbotFlags[sock.triggerSender]
      } catch (err) {
        console.error(chalk.red('[SubBot code]'), err?.message || err)
        if (m) await m.reply('- _No se pudo generar el cÃ³digo. Intenta de nuevo._').catch(() => {})
        delete global.subbotFlags[sock.triggerSender]
      }
    }

    // QR image (requiere paquete `qrcode`)
    if (qr && !isCode && fromCommand && global.subbotFlags[sock.triggerSender]) {
      try {
        const QRCode = (await import('qrcode')).default
        const buffer = await QRCode.toBuffer(qr, { scale: 8, margin: 2 })
        const qrMsg = await mainSock.sendMessage(
          m.chat,
          { image: buffer, caption: caption || '- _Escanea el QR para vincular el socket._' },
          { quoted: m }
        )
        delete global.subbotFlags[sock.triggerSender]
        setTimeout(() => {
          mainSock?.sendMessage(m.chat, { delete: qrMsg.key }).catch(() => {})
        }, 60_000)
      } catch (err) {
        console.error(chalk.red('[SubBot QR]'), err?.message || err)
        if (m) {
          await m.reply(
            '- _No se pudo generar el QR. Instala el paquete:_ `npm i qrcode`\n- _O usa *code* en vez de *qr*._'
          ).catch(() => {})
        }
        delete global.subbotFlags[sock.triggerSender]
      }
    }

    if (connection === 'open') {
      if (webRequest) webRequest.status = 'connected'
      bootTime = Date.now()
      botReady = true
      sock.uptime = Date.now()
      sock.isInit = true
      sock.userId = clean(sock.user?.id)
      const botJid = normalizeJid(sock.user.id)
      initSettings(botJid)

      removeFromConns(sock.userId)
      global.conns.push(sock)

      delete reintentos[id]
      delete reintentos[sock.userId]
      const pending = reconnectTimers.get(id)
      if (pending) clearTimeout(pending)
      reconnectTimers.delete(id)
      console.log(chalk.cyan(`[SubBot] conectado: ${sock.userId}`))

      const flagFile = path.join(sessionFolder, 'msg_sent.flag')
      if (sock.commandTriggered && !fs.existsSync(flagFile) && m && !silent) {
        await m.reply(`- _Socket vinculado correctamente._ â\n- _NÃºmero:_ @${sock.userId}`, {
          mentions: [`${sock.userId}@s.whatsapp.net`]
        }).catch(() => {})
        fs.writeFileSync(flagFile, '1')
        sock.commandTriggered = false
      }
    }

    if (connection === 'close') {
      if (sock.manualDisconnect || manualStops.has(id)) {
        if (webRequest && webRequest.status === 'connected') webRequest.status = 'disconnected'
        return
      }
      const botId = sock.userId || id
      const reason = lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.output?.payload?.statusCode || 0
      const intentos = reintentos[id] || 0
      reintentos[id] = intentos + 1
      removeFromConns(botId)

      // WhatsApp confirmó que la autorización fue revocada o la sesión es inválida.
      // En este caso sí eliminamos las credenciales para liberar el espacio y
      // permitir una vinculación nueva. Los cierres temporales se conservan.
      if ([DisconnectReason.loggedOut, 401, 403].includes(reason)) {
        delete reintentos[id]
        delete reintentos[botId]
        const pending = reconnectTimers.get(id)
        if (pending) clearTimeout(pending)
        reconnectTimers.delete(id)
        manualStops.add(id)
        sock.manualDisconnect = true
        if (webRequest) {
          webRequest.status = 'error'
          webRequest.error = 'WhatsApp invalidó o revocó esta sesión. Se eliminaron sus credenciales; vuelve a vincular el socket.'
        }
        try {
          fs.rmSync(sessionFolder, { recursive: true, force: true })
          console.log(chalk.yellow(`[SubBot] ${botId} sesión inválida (${reason}); credenciales eliminadas.`))
        } catch (error) {
          console.error(chalk.red(`[SubBot] No se pudo borrar la sesión inválida ${botId}:`), error?.message || error)
        }
        return
      }

      // Un cierre durante el QR/código puede ser temporal. Reintentar usando
      // la misma solicitud web para que el nuevo QR/código llegue al panel.
      if (webRequest && webRequest.status !== 'connected') {
        webRequest.status = 'starting'
        webRequest.error = null
      }
      const attempt = reintentos[id] || 1
      const delay = Math.min(3000 * (2 ** Math.min(attempt - 1, 5)), 60000)
      console.log(chalk.yellow(`[SubBot] ${botId} desconectado (${reason}), reintento ${attempt} en ${Math.round(delay / 1000)}s...`))
      const previousTimer = reconnectTimers.get(id)
      if (previousTimer) clearTimeout(previousTimer)
      const timer = setTimeout(() => {
        reconnectTimers.delete(id)
        if (manualStops.has(id)) return
        if (!fs.existsSync(path.join(sessionFolder, 'creds.json'))) {
          console.log(chalk.yellow(`[SubBot] ${id}: no hay credenciales guardadas; se omite la reconexión.`))
          return
        }
        startSubBot({
          m,
          mainSock: global.client || mainSock,
          phone: path.basename(sessionFolder),
          isCode: false,
          fromCommand: false,
          silent: true,
          webRequest
        }).catch(error => {
          if (webRequest) {
            webRequest.status = 'error'
            webRequest.error = error?.message || 'No se pudo reintentar la conexión.'
          }
          console.error(chalk.red('[SubBot reconnect]'), error?.message || error)
        })
      }, delay)
      reconnectTimers.set(id, timer)
    }
  })

  return sock
}

/** Restaura todos los sub-bots guardados al iniciar el bot principal */
export async function restoreAllSubs(mainSock) {
  const folders = listSubFolders()
  if (!folders.length) {
    console.log(chalk.gray('[SubBot] no hay sesiones para restaurar'))
    return
  }
  console.log(chalk.cyan(`[SubBot] restaurando ${folders.length} sesiÃ³n(es)...`))
  for (const id of folders) {
    try {
      await startSubBot({ mainSock, phone: id, fromCommand: false, silent: true })
    } catch (e) {
      console.error(chalk.red(`[SubBot] error restaurando ${id}:`), e?.message || e)
    }
  }
}

export async function disconnectSubBot(sessionId) {
  const id = clean(sessionId)
  if (!id) throw new Error('Identificador de sesión inválido')
  manualStops.add(id)
  const pending = reconnectTimers.get(id)
  if (pending) clearTimeout(pending)
  reconnectTimers.delete(id)
  delete reintentos[id]
  ensureSubsDir()
  const sessionFolder = path.join(SUBS_DIR, id)
  const socket = getActiveSubs().find(sock =>
    path.resolve(sock.sessionFolder || '') === path.resolve(sessionFolder)
  )
  if (socket) {
    socket.manualDisconnect = true
    removeFromConns(socket.userId || id)
    try {
      await socket.logout()
    } catch {}
  }
  fs.rmSync(sessionFolder, { recursive: true, force: true })
  return true
}

export function canCreateMoreSubs() {
  return countSubs() < MAX_SUBS
}

export { MAX_SUBS }
