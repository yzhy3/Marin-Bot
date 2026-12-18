/**
 * Torre de Control — Panel Web para Marin-MD
 * ES Modules | Express only
 */

import express from 'express'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import os from 'os'
import crypto from 'crypto'
import { saveDatabase } from './lib/database.js'
import { countSubs, getActiveSubs, listSubFolders, SUBS_DIR, MAX_SUBS, canCreateMoreSubs, startSubBot, disconnectSubBot } from './lib/subbot.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const PANEL_PASSWORD = process.env.PANEL_PASSWORD || 'marin2026'
const PORT = Number(process.env.PORT || process.env.SERVER_PORT || 3000)
const TOKENS_FILE = path.join(__dirname, 'storage', 'panel-tokens.json')
const MAX_TOKENS = 50
const webPairingRequests = new Map()
const pairingAttempts = new Map()
const PAIRING_TTL = 2 * 60 * 1000

function panelCors(req, res, next) {
  const origin = req.headers.origin
  const configured = (process.env.PANEL_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean)
  const local = ['http://localhost:3000', 'http://127.0.0.1:3000']
  if (origin && (configured.includes(origin) || local.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Panel-Token')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
}

function loadTokens() {
  try {
    if (!fs.existsSync(TOKENS_FILE)) return []
    const raw = fs.readFileSync(TOKENS_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(t => typeof t === 'string' && t.length > 10)
  } catch {
    return []
  }
}

function saveTokens(tokensSet) {
  try {
    fs.mkdirSync(path.dirname(TOKENS_FILE), { recursive: true })
    const list = [...tokensSet].slice(-MAX_TOKENS)
    fs.writeFileSync(TOKENS_FILE, JSON.stringify(list, null, 2), 'utf8')
  } catch (e) {
    console.error('[Torre de Control] Error guardando tokens:', e.message)
  }
}

const validTokens = new Set(loadTokens())

function generateToken() {
  return crypto.randomBytes(32).toString('hex')
}

function extractToken(req) {
  const headerToken = req.headers['x-panel-token']
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim()
  }
  
  const authHeader = req.headers.authorization
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim()
  }
  
  if (typeof req.query?.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim()
  }
  
  return ''
}

function authMiddleware(req, res, next) {
  if (req.path === '/login') return next()
  
  const token = extractToken(req)
  if (!token || !validTokens.has(token)) {
    return res.status(401).json({ ok: false, error: 'No autorizado' })
  }
  
  next()
}

export function startPanel() {
  const app = express()
  
  app.use(panelCors)
  app.use(express.json({ limit: '1mb' }))
  app.use(express.static(path.join(__dirname, 'public')))

  // ---------- SUB-BOTS GATEWAY (FuckApi -> panel, mismo puerto 3030) ----------
  const SUBBOT_GATEWAY_SECRET = process.env.MARIN_SUBBOT_GATEWAY_SECRET || ''
  const OWNERS_FILE = path.join(__dirname, 'storage', 'subbot-owners.json')
  const subbotRequests = new Map()
  const subbotAttempts = new Map()

  function readSubbotOwners() {
    try {
      const value = JSON.parse(fs.readFileSync(OWNERS_FILE, 'utf8'))
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
    } catch { return {} }
  }
  let subbotOwners = readSubbotOwners()
  function saveSubbotOwners() {
    fs.mkdirSync(path.dirname(OWNERS_FILE), { recursive: true })
    const temp = OWNERS_FILE + '.tmp'
    fs.writeFileSync(temp, JSON.stringify(subbotOwners, null, 2), 'utf8')
    fs.renameSync(temp, OWNERS_FILE)
  }
  function ownerItems(ownerId) {
    if (!Array.isArray(subbotOwners[ownerId])) subbotOwners[ownerId] = []
    return subbotOwners[ownerId]
  }
  function removeOwnerItem(ownerId, sessionId) {
    subbotOwners[ownerId] = ownerItems(ownerId).filter(item => item.sessionId !== sessionId)
    if (!subbotOwners[ownerId].length) delete subbotOwners[ownerId]
    saveSubbotOwners()
  }
  function cleanSubbotPhone(value = '') { return String(value).replace(/\D/g, '') }
  function activeSocket(sessionId) {
    return getActiveSubs().find(sock => path.basename(sock.sessionFolder || '') === String(sessionId)) || null
  }

  // WhatsApp logout: quitar el socket de la lista del propietario.
  global.onSubBotSessionRemoved = sessionId => {
    for (const ownerId of Object.keys(subbotOwners)) removeOwnerItem(ownerId, sessionId)
  }
  function pruneMissingOwnerSessions(ownerId) {
    const existing = new Set(listSubFolders())
    const before = ownerItems(ownerId)
    const kept = before.filter(item => existing.has(String(item.sessionId)))
    if (kept.length !== before.length) {
      if (kept.length) subbotOwners[ownerId] = kept
      else delete subbotOwners[ownerId]
      saveSubbotOwners()
    }
    return kept
  }

  app.use('/api/subbots', (req, res, next) => {
    const supplied = req.headers['x-marin-gateway-secret']
    const ownerId = req.headers['x-marin-owner-id']
    const a = Buffer.from(typeof supplied === 'string' ? supplied : '')
    const b = Buffer.from(SUBBOT_GATEWAY_SECRET)
    if (!SUBBOT_GATEWAY_SECRET || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ ok: false, error: 'Gateway no autorizado.' })
    }
    if (typeof ownerId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerId)) {
      return res.status(401).json({ ok: false, error: 'Propietario no válido.' })
    }
    req.subbotOwnerId = ownerId
    next()
  })

  app.post('/api/subbots/connect', async (req, res) => {
    try {
      const ownerId = req.subbotOwnerId
      const method = req.body?.method
      const phone = cleanSubbotPhone(req.body?.phone)
      if (!['qr', 'code'].includes(method)) return res.status(400).json({ ok: false, error: 'Método de vinculación no válido.' })
      if (method === 'code' && (phone.length < 8 || phone.length > 15)) return res.status(400).json({ ok: false, error: 'Introduce un número internacional válido.' })
      if (!global.client?.user?.id) return res.status(503).json({ ok: false, error: 'El bot principal todavía no está conectado.' })

      const now = Date.now()
      const attempts = (subbotAttempts.get(ownerId) || []).filter(time => now - time < 10 * 60 * 1000)
      if (attempts.length >= 4) return res.status(429).json({ ok: false, error: 'Demasiados intentos. Espera unos minutos.' })
      attempts.push(now)
      subbotAttempts.set(ownerId, attempts)

      const owned = pruneMissingOwnerSessions(ownerId)
      if (owned.length >= MAX_SUBS) {
        return res.status(409).json({ ok: false, error: 'Tu plan Free permite vincular un solo socket. Elimina la sesión actual para vincular otra.' })
      }
      if (method === 'code' && owned.some(item => item.phone === phone || item.sessionId === phone)) {
        return res.status(409).json({ ok: false, error: 'Ese número ya está registrado en tu cuenta.' })
      }
      if (method === 'code' && getActiveSubs().some(sock => cleanSubbotPhone(sock.userId || sock.user?.id) === phone)) {
        return res.status(409).json({ ok: false, error: 'Ese número ya tiene un Sub-Bot conectado.' })
      }

      let sessionId = phone
      if (method === 'qr') {
        do { sessionId = String(crypto.randomInt(10000000000000, 99999999999999)) }
        while (listSubFolders().includes(sessionId))
      }
      if (listSubFolders().includes(sessionId) || activeSocket(sessionId)) {
        return res.status(409).json({ ok: false, error: 'Ya existe una sesión con ese identificador.' })
      }

      const requestId = crypto.randomUUID()
      const state = { ownerId, requestId, sessionId, phone: method === 'code' ? phone : '', method, status: 'starting', qr: null, code: null, error: null, createdAt: now }
      subbotRequests.set(requestId, state)
      owned.push({ sessionId, phone: state.phone, createdAt: now })
      saveSubbotOwners()

      startSubBot({ mainSock: global.client, phone: sessionId, isCode: method === 'code', fromCommand: false, silent: true, webRequest: state })
        .catch(async error => {
          state.status = 'error'
          state.error = error?.message || 'No se pudo iniciar el Sub-Bot.'
          await disconnectSubBot(sessionId).catch(() => {})
          removeOwnerItem(ownerId, sessionId)
        })

      const timer = setTimeout(async () => {
        const current = subbotRequests.get(requestId)
        if (!current) return
        if (current.status !== 'connected') {
          current.status = 'expired'
          await disconnectSubBot(sessionId).catch(() => {})
          removeOwnerItem(ownerId, sessionId)
        }
        subbotRequests.delete(requestId)
      }, 120000)
      timer.unref?.()
      return res.status(202).json({ ok: true, requestId })
    } catch (error) {
      return res.status(500).json({ ok: false, error: error?.message || 'Error interno.' })
    }
  })

  app.get('/api/subbots/connect/:requestId', (req, res) => {
    const state = subbotRequests.get(req.params.requestId)
    if (!state || state.ownerId !== req.subbotOwnerId) return res.status(404).json({ ok: false, status: 'expired', error: 'Solicitud inexistente o vencida.' })
    return res.json({ ok: true, status: state.status, qr: state.qr, code: state.code, phone: state.phone, error: state.error })
  })

  app.get('/api/subbots', (req, res) => {
    const sessions = pruneMissingOwnerSessions(req.subbotOwnerId).map(item => {
      const socket = activeSocket(item.sessionId)
      const credsPath = path.join(SUBS_DIR, item.sessionId, 'creds.json')
      let savedMe = null
      try {
        const creds = JSON.parse(fs.readFileSync(credsPath, 'utf8'))
        savedMe = creds?.me || null
      } catch {}
      const saved = fs.existsSync(credsPath)
      const savedPhone = cleanSubbotPhone(savedMe?.id || savedMe?.lid || '')
      const connected = Boolean(socket?.user?.id)
      return {
        sessionId: item.sessionId,
        phone: cleanSubbotPhone(socket?.userId || socket?.user?.id || item.phone || savedPhone || item.sessionId),
        connected,
        saved,
        status: connected ? 'connected' : saved ? 'reconnecting' : 'missing',
        name: socket?.user?.name || socket?.user?.notify || savedMe?.name || null,
        createdAt: item.createdAt
      }
    })
    return res.json({ ok: true, limit: MAX_SUBS, total: countSubs(), sockets: sessions })
  })

  app.delete('/api/subbots/connect/:requestId', async (req, res) => {
    const state = subbotRequests.get(req.params.requestId)
    if (!state || state.ownerId !== req.subbotOwnerId) return res.status(404).json({ ok: false, error: 'Solicitud inexistente o vencida.' })
    if (state.status === 'connected') return res.status(409).json({ ok: false, error: 'El socket ya está conectado. Elimínalo desde Mis sockets.' })
    state.status = 'cancelled'
    subbotRequests.delete(req.params.requestId)
    await disconnectSubBot(state.sessionId).catch(() => {})
    removeOwnerItem(req.subbotOwnerId, state.sessionId)
    return res.json({ ok: true, message: 'Vinculación cancelada.' })
  })

  app.delete('/api/subbots/:sessionId', async (req, res) => {
    const sessionId = cleanSubbotPhone(req.params.sessionId)
    if (!sessionId || !ownerItems(req.subbotOwnerId).some(item => item.sessionId === sessionId)) {
      return res.status(404).json({ ok: false, error: 'Ese socket no pertenece a tu cuenta.' })
    }
    try {
      await disconnectSubBot(sessionId)
      removeOwnerItem(req.subbotOwnerId, sessionId)
      return res.json({ ok: true, message: 'Socket desconectado y sesión eliminada.' })
    } catch (error) {
      return res.status(500).json({ ok: false, error: error?.message || 'No se pudo eliminar el socket.' })
    }
  })

  app.use('/api', authMiddleware)
  
  // ---------- LOGIN ----------
  app.post('/api/login', (req, res) => {
    const { password } = req.body || {}
    if (typeof password === 'string' && password === PANEL_PASSWORD) {
      const token = generateToken()
      validTokens.add(token)
      
      while (validTokens.size > MAX_TOKENS) {
        const first = validTokens.values().next().value
        validTokens.delete(first)
      }
      
      saveTokens(validTokens)
      return res.json({ ok: true, token })
    }
    
    return res.status(401).json({ ok: false, error: 'Contraseña incorrecta' })
  })
  
  // ---------- VERIFY SESSION ----------
  app.get('/api/session', (req, res) => {
    res.json({ ok: true, authenticated: true })
  })
  
  // ---------- STATUS ----------
  app.get('/api/status', (req, res) => {
    try {
      const user = global.client?.user || null
      const mem = process.memoryUsage()
      const chats = global.db?.data?.chats || {}
      const users = global.db?.data?.users || {}
      
      const totalGroups = Object.keys(chats).filter(j => j.endsWith('@g.us')).length
      const totalUsers = Object.keys(users).length
      
      res.json({
        ok: true,
        connected: !!(user && (user.id || user.jid)),
        number: user ? String(user.id || user.jid || '').split(':')[0].split('@')[0] : null,
        name: user?.name || user?.notify || global.botName || 'Marin',
        uptime: process.uptime(),
        ram: {
          usedMB: Math.round(mem.rss / 1024 / 1024),
          heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
          heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024)
        },
        groups: totalGroups,
        users: totalUsers,
        platform: os.platform(),
        node: process.version
      })
    } catch (e) {
      res.status(500).json({ ok: false, error: e.message })
    }
  })
  

  // ---------- WEB SUB-BOT PAIRING ----------
  app.post('/api/subbots/connect', async (req, res) => {
    try {
      const { phone, method } = req.body || {}
      const id = String(phone || '').replace(/\\D/g, '')
      if (id.length < 8 || id.length > 15 || !['code', 'qr'].includes(method)) {
        return res.status(400).json({ ok: false, error: 'Número o método de vinculación inválido' })
      }
      const ip = req.ip || req.socket?.remoteAddress || 'unknown'
      const now = Date.now()
      const recent = (pairingAttempts.get(ip) || []).filter(t => now - t < 10 * 60 * 1000)
      if (recent.length >= 4) return res.status(429).json({ ok: false, error: 'Demasiados intentos. Espera unos minutos.' })
      recent.push(now)
      pairingAttempts.set(ip, recent)
      if (!canCreateMoreSubs()) return res.status(409).json({ ok: false, error: 'Se alcanzó el límite de Sub-Bots.' })
      if (listSubFolders().includes(id) || getActiveSubs().some(sock => String(sock.userId || sock.user?.id || '').replace(/\\D/g, '') === id)) {
        return res.status(409).json({ ok: false, error: 'Ese número ya tiene una sesión guardada o activa.' })
      }

      const requestId = crypto.randomUUID()
      const state = { status: 'starting', method, phone: id, createdAt: now }
      webPairingRequests.set(requestId, state)
      setTimeout(() => {
        const current = webPairingRequests.get(requestId)
        if (current && current.status !== 'connected') {
          current.status = 'expired'
          webPairingRequests.delete(requestId)
        }
      }, PAIRING_TTL).unref?.()

      startSubBot({
        phone: id,
        isCode: method === 'code',
        fromCommand: false,
        silent: true,
        webRequest: state
      }).catch(error => {
        state.status = 'error'
        state.error = error?.message || 'No se pudo iniciar el Sub-Bot'
      })

      return res.status(202).json({ ok: true, requestId })
    } catch (e) {
      return res.status(500).json({ ok: false, error: e.message })
    }
  })

  app.get('/api/subbots/connect/:requestId', (req, res) => {
    const state = webPairingRequests.get(req.params.requestId)
    if (!state) return res.status(404).json({ ok: false, status: 'expired', error: 'La solicitud ya no existe o expiró.' })
    res.json({
      ok: true,
      status: state.status,
      code: state.code || null,
      qr: state.qr || null,
      error: state.error || null
    })
  })

  // ---------- USERS / RANKINGS ----------
  app.get('/api/users', (req, res) => {
    try {
      const users = global.db?.data?.users || {}
      const names = global.db?.data?.nombres || {}
      const list = Object.entries(users).map(([jid, raw]) => {
        const u = raw || {}
        const level = Number(u.level) || 1
        const exp = Number(u.exp) || 0
        return {
          jid,
          name: names[jid] || u.name || jid.split('@')[0],
          registered: !!u.registered,
          banned: !!u.banned,
          level,
          exp,
          role: u.role || 'Novato',
          coins: Number(u.coins) || 0,
          diamonds: Number(u.diamonds) || 0,
          bank: Number(u.bank) || 0
        }
      })
      list.sort((a, b) => b.level - a.level || b.exp - a.exp)
      res.json({ ok: true, users: list })
    } catch (e) {
      res.status(500).json({ ok: false, error: e.message })
    }
  })

  // ---------- BOT ANALYTICS ----------
  app.get('/api/analytics', (req, res) => {
    try {
      const users = Object.values(global.db?.data?.users || {})
      const chats = global.db?.data?.chats || {}
      const roles = {}
      let coins = 0, diamonds = 0, bank = 0, registered = 0, banned = 0
      for (const user of users) {
        const role = user?.role || 'Novato'
        roles[role] = (roles[role] || 0) + 1
        coins += Number(user?.coins) || 0
        diamonds += Number(user?.diamonds) || 0
        bank += Number(user?.bank) || 0
        if (user?.registered) registered++
        if (user?.banned) banned++
      }
      const activeSubs = getActiveSubs()
      const savedSubs = countSubs()
      res.json({
        ok: true,
        totals: {
          users: users.length,
          registered,
          banned,
          groups: Object.keys(chats).filter(jid => jid.endsWith('@g.us')).length,
          coins,
          diamonds,
          bank,
          subsSaved: savedSubs,
          subsOnline: activeSubs.length,
          subsLimit: MAX_SUBS
        },
        roles: Object.entries(roles).map(([role, count]) => ({ role, count })).sort((a, b) => b.count - a.count),
        subs: activeSubs.map(sock => ({
          jid: String(sock.user?.id || sock.userId || '').split(':')[0],
          name: sock.user?.name || sock.user?.notify || 'Sub-Bot',
          online: !!sock.user?.id
        })),
        savedSubs: listSubFolders()
      })
    } catch (e) {
      res.status(500).json({ ok: false, error: e.message })
    }
  })

  // ---------- GROUPS ----------
  app.get('/api/groups', async (req, res) => {
    try {
      let groups = []
      const sock = global.client
      
      if (sock?.groupFetchAllParticipating) {
        try {
          const participating = await sock.groupFetchAllParticipating()
          groups = Object.values(participating || {}).map(g => {
            const chat = global.db?.data?.chats?.[g.id] || {}
            return {
              jid: g.id,
              name: g.subject || g.id,
              participants: g.participants?.length || 0,
              welcome: !!chat.welcome,
              detect: !!chat.detect,
              antilink: !!chat.antilink,
              bot: chat.bot !== false,
              nsfw: !!chat.nsfw,
              antidelete: !!chat.antidelete,
              antispam: !!chat.antispam
            }
          })
        } catch {}
      }
      
      if (groups.length === 0 && global.db?.data?.chats) {
        groups = Object.entries(global.db.data.chats)
          .filter(([jid]) => jid.endsWith('@g.us'))
          .map(([jid, chat]) => ({
            jid,
            name: chat.name || jid,
            participants: 0,
            welcome: !!chat.welcome,
            detect: !!chat.detect,
            antilink: !!chat.antilink,
            bot: chat.bot !== false,
            nsfw: !!chat.nsfw,
            antidelete: !!chat.antidelete,
            antispam: !!chat.antispam
          }))
      }
      
      groups.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
      res.json({ ok: true, groups })
    } catch (e) {
      res.status(500).json({ ok: false, error: e.message })
    }
  })
  
  // ---------- TOGGLE ----------
  app.post('/api/groups/toggle', (req, res) => {
    try {
      const { jid, setting, value } = req.body || {}
      const allowed = ['welcome', 'detect', 'antilink', 'bot', 'nsfw', 'antidelete', 'antispam']
      
      if (!jid || !allowed.includes(setting)) {
        return res.status(400).json({ ok: false, error: 'Parámetros inválidos' })
      }
      
      if (!global.db?.data?.chats) {
        return res.status(500).json({ ok: false, error: 'Base de datos no lista' })
      }
      
      if (!global.db.data.chats[jid]) {
        global.db.data.chats[jid] = {}
      }
      
      global.db.data.chats[jid][setting] = !!value
      if (typeof saveDatabase === 'function') saveDatabase()
      
      res.json({ ok: true, jid, setting, value: !!value })
    } catch (e) {
      res.status(500).json({ ok: false, error: e.message })
    }
  })
  
  // ---------- SEND MESSAGE ----------
  app.post('/api/send-message', async (req, res) => {
    try {
      const { jid, text } = req.body || {}
      if (!jid || !text?.trim()) {
        return res.status(400).json({ ok: false, error: 'jid y text son obligatorios' })
      }
      
      const sock = global.client
      if (!sock?.sendMessage) {
        return res.status(503).json({ ok: false, error: 'Bot no conectado' })
      }
      
      await sock.sendMessage(jid, { text: text.trim() })
      res.json({ ok: true, message: 'Mensaje enviado' })
    } catch (e) {
      res.status(500).json({ ok: false, error: e.message })
    }
  })
  
  // ---------- RESTART ----------
  app.post('/api/restart', (req, res) => {
    res.json({ ok: true, message: 'Reiniciando bot...' })
    setTimeout(() => process.exit(0), 800)
  })
  
  // SPA fallback (compatible con Express 4 y Express 5)
  const indexPath = path.join(__dirname, 'public', 'index.html')
  app.get('/{*splat}', (req, res) => {
    res.sendFile(indexPath)
  })
  
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Torre de Control] Panel activo → http://n3.boxmine.xyz:${PORT}`)
    console.log(`[Torre de Control] Tokens cargados: ${validTokens.size}`)
    console.log(`[Torre de Control] Password: ${PANEL_PASSWORD === 'marin2026' ? 'marin2026 (default)' : '(desde PANEL_PASSWORD)'}`)
  })
  
  return app
}

export default startPanel