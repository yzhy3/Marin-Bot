/**
 * Marin-MD · API independiente para Sub-Bots
 * No modifica el panel existente. Solo acepta peticiones del servidor web
 * mediante un secreto compartido; el propietario lo valida la API web.
 */
import express from 'express'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import {
  canCreateMoreSubs,
  countSubs,
  getActiveSubs,
  listSubFolders,
  startSubBot,
  disconnectSubBot
} from './lib/subbot.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OWNERS_FILE = path.join(__dirname, 'storage', 'subbot-owners.json')
const REQUEST_TTL = 2 * 60 * 1000
const requests = new Map()
const attempts = new Map()

function readOwners() {
  try {
    const value = JSON.parse(fs.readFileSync(OWNERS_FILE, 'utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

let owners = readOwners()

function saveOwners() {
  fs.mkdirSync(path.dirname(OWNERS_FILE), { recursive: true })
  const tmp = OWNERS_FILE + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(owners, null, 2), 'utf8')
  fs.renameSync(tmp, OWNERS_FILE)
}

function cleanPhone(value = '') {
  return String(value).replace(/\D/g, '')
}

function secureEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

function findSocket(sessionId) {
  return getActiveSubs().find(sock =>
    path.basename(sock.sessionFolder || '') === String(sessionId)
  ) || null
}

function ownerSessions(ownerId) {
  if (!Array.isArray(owners[ownerId])) owners[ownerId] = []
  return owners[ownerId]
}

function removeOwnerSession(ownerId, sessionId) {
  owners[ownerId] = ownerSessions(ownerId).filter(item => item.sessionId !== sessionId)
  if (!owners[ownerId].length) delete owners[ownerId]
  saveOwners()
}

export function startSubBotApi() {
  const secret = process.env.SUBBOT_API_SECRET
  if (!secret || secret.length < 32) {
    console.warn('[SubBot API] Desactivada: configura SUBBOT_API_SECRET (mínimo 32 caracteres).')
    return null
  }

  if (global.__subBotApiServer) return global.__subBotApiServer

  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '256kb' }))

  app.use('/api/subbots', (req, res, next) => {
    const supplied = req.headers['x-marin-subbot-secret']
    if (!secureEqual(supplied, secret)) {
      return res.status(401).json({ ok: false, error: 'No autorizado.' })
    }
    const ownerId = req.headers['x-marin-owner-id']
    if (typeof ownerId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(ownerId)) {
      return res.status(401).json({ ok: false, error: 'Propietario no válido.' })
    }
    req.ownerId = ownerId
    next()
  })

  app.get('/health', (_req, res) => res.json({ ok: true, service: 'marin-subbot-api' }))

  app.post('/api/subbots/connect', async (req, res) => {
    const ownerId = req.ownerId
    const { method } = req.body || {}
    const phone = cleanPhone(req.body?.phone)
    if (!['qr', 'code'].includes(method)) {
      return res.status(400).json({ ok: false, error: 'Método de vinculación no válido.' })
    }
    if (method === 'code' && (phone.length < 8 || phone.length > 15)) {
      return res.status(400).json({ ok: false, error: 'Introduce un número internacional válido.' })
    }

    const now = Date.now()
    const history = (attempts.get(ownerId) || []).filter(time => now - time < 10 * 60 * 1000)
    if (history.length >= 4) {
      return res.status(429).json({ ok: false, error: 'Demasiados intentos. Espera unos minutos.' })
    }
    history.push(now)
    attempts.set(ownerId, history)

    if (!canCreateMoreSubs()) {
      return res.status(409).json({ ok: false, error: 'Se alcanzó el límite de Sub-Bots.' })
    }

    const owned = ownerSessions(ownerId)
    if (method === 'code' && owned.some(item => item.phone === phone || item.sessionId === phone)) {
      return res.status(409).json({ ok: false, error: 'Ese número ya está registrado en tu cuenta.' })
    }
    if (method === 'code' && getActiveSubs().some(sock =>
      cleanPhone(sock.userId || sock.user?.id) === phone
    )) {
      return res.status(409).json({ ok: false, error: 'Ese número ya tiene un Sub-Bot conectado.' })
    }

    if (!global.client?.user?.id) {
      return res.status(503).json({ ok: false, error: 'El bot principal todavía no está conectado.' })
    }

    let sessionId = phone
    if (method === 'qr') {
      do {
        sessionId = String(crypto.randomInt(10000000000000, 99999999999999))
      } while (listSubFolders().includes(sessionId))
    }

    if (listSubFolders().includes(sessionId) || findSocket(sessionId)) {
      return res.status(409).json({ ok: false, error: 'Ya existe una sesión con ese identificador.' })
    }

    const requestId = crypto.randomUUID()
    const state = {
      ownerId,
      requestId,
      sessionId,
      phone: method === 'code' ? phone : '',
      method,
      status: 'starting',
      qr: null,
      code: null,
      error: null,
      createdAt: now
    }
    requests.set(requestId, state)
    owned.push({ sessionId, phone: state.phone, createdAt: now })
    saveOwners()

    startSubBot({
      mainSock: global.client,
      phone: sessionId,
      isCode: method === 'code',
      fromCommand: false,
      silent: true,
      webRequest: state
    }).catch(async error => {
      state.status = 'error'
      state.error = error?.message || 'No se pudo iniciar el Sub-Bot.'
      await disconnectSubBot(sessionId).catch(() => {})
      removeOwnerSession(ownerId, sessionId)
    })

    const timer = setTimeout(async () => {
      const current = requests.get(requestId)
      if (!current) return
      if (current.status !== 'connected') {
        current.status = 'expired'
        await disconnectSubBot(sessionId).catch(() => {})
        removeOwnerSession(ownerId, sessionId)
      }
      requests.delete(requestId)
    }, REQUEST_TTL)
    timer.unref?.()

    return res.status(202).json({ ok: true, requestId })
  })

  app.get('/api/subbots/connect/:requestId', (req, res) => {
    const state = requests.get(req.params.requestId)
    if (!state || state.ownerId !== req.ownerId) {
      return res.status(404).json({ ok: false, error: 'Solicitud inexistente o vencida.' })
    }
    return res.json({
      ok: true,
      status: state.status,
      method: state.method,
      qr: state.qr,
      code: state.code,
      phone: state.phone,
      error: state.error
    })
  })

  app.get('/api/subbots', (req, res) => {
    let changed = false
    const sessions = ownerSessions(req.ownerId).map(item => {
      const socket = findSocket(item.sessionId)
      if (socket?.userId && item.phone !== socket.userId) {
        item.phone = socket.userId
        changed = true
      }
      return {
        sessionId: item.sessionId,
        phone: socket?.userId || item.phone || item.sessionId,
        connected: Boolean(socket?.user?.id),
        name: socket?.user?.name || socket?.user?.notify || null,
        createdAt: item.createdAt
      }
    })
    if (changed) saveOwners()
    return res.json({ ok: true, limit: 20, total: countSubs(), sockets: sessions })
  })

  app.delete('/api/subbots/connect/:requestId', async (req, res) => {
    const state = requests.get(req.params.requestId)
    if (!state || state.ownerId !== req.ownerId) {
      return res.status(404).json({ ok: false, error: 'Solicitud inexistente o vencida.' })
    }
    if (state.status === 'connected') {
      return res.status(409).json({ ok: false, error: 'El socket ya está conectado. Elimínalo desde Mis sockets.' })
    }
    state.status = 'cancelled'
    requests.delete(req.params.requestId)
    await disconnectSubBot(state.sessionId).catch(() => {})
    removeOwnerSession(req.ownerId, state.sessionId)
    return res.json({ ok: true, message: 'Vinculación cancelada.' })
  })

  app.delete('/api/subbots/:sessionId', async (req, res) => {
    const sessionId = cleanPhone(req.params.sessionId)
    const owned = ownerSessions(req.ownerId)
    if (!sessionId || !owned.some(item => item.sessionId === sessionId)) {
      return res.status(404).json({ ok: false, error: 'Ese socket no pertenece a tu cuenta.' })
    }
    try {
      await disconnectSubBot(sessionId)
      removeOwnerSession(req.ownerId, sessionId)
      return res.json({ ok: true, message: 'Socket desconectado y sesión eliminada.' })
    } catch (error) {
      return res.status(500).json({ ok: false, error: error?.message || 'No se pudo eliminar el socket.' })
    }
  })

  const port = Number(process.env.SUBBOT_API_PORT || 3031)
  const host = process.env.SUBBOT_API_HOST || '0.0.0.0'
  const server = app.listen(port, host, () => {
    console.log('[SubBot API] escuchando en ' + host + ':' + port)
  })
  server.on('error', error => {
    console.error('[SubBot API] error:', error?.message || error)
    global.__subBotApiServer = null
  })
  global.__subBotApiServer = server
  return server
}
