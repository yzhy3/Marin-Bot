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
import { countSubs, getActiveSubs, listSubFolders, MAX_SUBS, canCreateMoreSubs, startSubBot } from './lib/subbot.js'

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