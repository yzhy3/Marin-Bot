import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbDir = path.join(__dirname, 'database')
const dbPath = path.join(dbDir, 'database.json')
const SAVE_EVERY_MS = 30_000

let lastSaved = ''
let started = false

const freshDb = () => ({ users: {}, chats: {}, settings: {}, nombres: {} })

global.db = { data: freshDb() }

export function loadDatabase() {
fs.mkdirSync(dbDir, { recursive: true })

if (fs.existsSync(dbPath)) {
try {
const raw = fs.readFileSync(dbPath, 'utf-8')
global.db.data = { ...freshDb(), ...JSON.parse(raw) }
} catch {
console.error('❌ Database corrupta, creando nueva (copia en database.json.bak)')
try { fs.copyFileSync(dbPath, dbPath + '.bak') } catch {}
global.db.data = freshDb()
}
}

if (!started) {
started = true
setInterval(saveDatabase, SAVE_EVERY_MS).unref()

const shutdown = () => {
saveDatabase()
process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.on('exit', saveDatabase)
}

saveDatabase()
}

export function saveDatabase() {
if (!global.db?.data) return

try {
const json = JSON.stringify(global.db.data, null, 2)
if (json === lastSaved) return

fs.mkdirSync(dbDir, { recursive: true })
fs.writeFileSync(dbPath + '.tmp', json)
fs.renameSync(dbPath + '.tmp', dbPath)
lastSaved = json
} catch (err) {
console.error('❌ Error guardando la database:', err.message)
}
}

export function resetDatabase() {
global.db.data = freshDb()
saveDatabase()
}

function applyDefaults(target, defaults) {
for (const [key, def] of Object.entries(defaults)) {
const value = target[key]
const invalid = value === undefined || (def !== null && typeof value !== typeof def)
if (invalid) target[key] = def !== null && typeof def === 'object' ? structuredClone(def) : def
}
return target
}

export const cuentaVacia = () => ({
registered: false,
hasRegisteredBefore: false,
name: null,
age: null,
id: null,
banned: false,
marry: null,

coins: 0,
diamonds: 0,
bank: 0,

exp: 0,
level: 1,
role: 'Novato',

lastHourly: 0,
lastDaily: 0,
lastWeekly: 0,
lastMine: 0,
lastMineXP: 0,
lastMine3: 0,
lastWork: 0,
lastRob: 0
})

export function initUser(jid) {
const users = global.db.data.users
users[jid] ||= {}
return applyDefaults(users[jid], cuentaVacia())
}

export const cuentaDe = jid => global.db.data.users[jid]

export function parejasDe(m) {
const chat = initChat(m.chat)
if (chat.parejas && typeof chat.parejas === 'object') return chat.parejas
chat.parejas = {}
if (!m.isGroup) return chat.parejas
const miembros = new Set((m.participants || []).flatMap(p => [p.id, p.jid, p.phoneNumber]).filter(Boolean).map(j => m.pn(j)))
const users = global.db.data.users
for (const [jid, u] of Object.entries(users)) {
if (u.marry && miembros.has(jid) && miembros.has(u.marry) && users[u.marry]?.marry === jid) chat.parejas[jid] = u.marry
}
return chat.parejas
}

export function guardarNombre(jid, nombre) {
global.db.data.nombres ||= {}
global.db.data.nombres[jid] = nombre
}

export function initChat(jid) {
const defaults = {
bot: true,
nsfw: false,
welcome: false,
detect: false,
antidelete: false,
antilink: false,
antispam: false,
autolevelup: false,
gifs: false,
modoadmin: false,
reaction: false,
welcomeMessage: null,
byeMessage: null,
muted: {},
warns: {},
primaryBot: null
}

const chats = global.db.data.chats
chats[jid] ||= {}
delete chats[jid].reg
delete chats[jid].cuentas
return applyDefaults(chats[jid], defaults)
}

export function initSettings(botJid) {
const defaults = {
self: false,
autoread: false,
antiprivate: false,
anticall: true
}

const settings = global.db.data.settings
settings[botJid] ||= {}
return applyDefaults(settings[botJid], defaults)
}
