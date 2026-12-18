import './settings.js'
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers
} from '@whiskeysockets/baileys'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import chalk from 'chalk'
import cfonts from 'cfonts'
import readline from 'readline'
import fs from 'fs'
import path from 'path'

import { loadDatabase, initSettings } from './lib/database.js'
import { cachedGroupMetadata, updateGroupParticipants, updateGroupInfo, cargarLidsOwner } from './lib/permissions.js'
import { normalizeJid } from './lib/helpers/jid.js'
import { loadPlugins, handler } from './handler.js'

import welcomeEvent from './lib/events/welcome.js'
import { detectParticipants, detectGroup, detectStub } from './lib/events/detect.js'
import { antideleteEvent } from './lib/events/antidelete.js'
import { restoreAllSubs } from './lib/subbot.js'

// ==================== BANNER ====================
const coloresBanner = ['#FCD116', '#2F6FDE', '#CE1126']
const anchoConsola = process.stdout.columns || 80
const { string: banner } = cfonts.render('Lucy', {
  font: anchoConsola >= 66 ? 'block' : 'chrome',
  align: 'center',
  gradient: coloresBanner,
  transitionGradient: true,
  space: false
})
console.log('\n' + banner.replace(/^\n+|\n+$/g, '') + '\n')
const lema = `Bot de WhatsApp · v${global.version} · By ${global.dev}`
console.log(' '.repeat(Math.max(0, Math.floor((anchoConsola - lema.length) / 2))) + [
  chalk.hex(coloresBanner[0])('Bot de WhatsApp'),
  chalk.hex(coloresBanner[1])(`v${global.version}`),
  chalk.hex(coloresBanner[2])(`By ${global.dev}`)
].join(chalk.gray(' · ')) + '\n')

// ==================== HELPERS ====================
const authDir = global.sessionName || './auth'
const logger = pino({ level: 'silent' })

const DIGITS = (s = '') => String(s).replace(/\D/g, '')

function normalizePhoneForPairing(input) {
  let s = DIGITS(input)
  if (!s) return ''
  if (s.startsWith('0')) s = s.replace(/^0+/, '')
  // Colombia: 10 dígitos empezando por 3 → agregar 57
  if (s.length === 10 && s.startsWith('3')) s = '57' + s
  // México
  if (s.startsWith('52') && !s.startsWith('521') && s.length >= 12) s = '521' + s.slice(2)
  // Argentina
  if (s.startsWith('54') && !s.startsWith('549') && s.length >= 11) s = '549' + s.slice(2)
  return s
}

const ask = question => new Promise(resolve => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  rl.question(question, answer => {
    rl.close()
    resolve(answer.trim())
  })
})

process.on('unhandledRejection', e => console.error(chalk.red('❌ unhandledRejection:'), e))
process.on('uncaughtException', e => console.error(chalk.red('❌ uncaughtException:'), e))

// ==================== CARGAR DB + PLUGINS ====================
loadDatabase()
await loadPlugins()

// ==================== SELECCIÓN DE MÉTODO ====================
const methodCodeQR = process.argv.includes('--qr')
const methodCode = process.argv.includes('--pairing') || process.argv.includes('code')

let opcion
let phoneNumber = global.botNumber || ''

if (methodCodeQR) {
  opcion = '1'
} else if (methodCode) {
  opcion = '2'
} else if (!fs.existsSync(path.join(authDir, 'creds.json'))) {
  console.log(chalk.bold.white('\nSeleccione una opción:'))
  console.log(chalk.blueBright('1. Con código QR'))
  console.log(chalk.cyan('2. Con código de texto de 8 dígitos'))
  opcion = await ask(chalk.white('--> '))
  
  while (!/^[1-2]$/.test(opcion)) {
    console.log(chalk.bold.redBright('No se permiten números que no sean 1 o 2, tampoco letras o símbolos especiales.'))
    opcion = await ask('--> ')
  }
  
  if (opcion === '2') {
    console.log(chalk.bold.redBright(`\nPor favor, Ingrese el número de WhatsApp.`))
    console.log(chalk.bold.yellowBright('Ejemplo: +50764866337'))
    const phoneInput = await ask(chalk.bold.magentaBright('---> '))
    phoneNumber = normalizePhoneForPairing(phoneInput)
    
    if (!phoneNumber || phoneNumber.length < 10) {
      console.log(chalk.red('Número inválido. Se usará el de settings.js si existe.'))
      phoneNumber = normalizePhoneForPairing(global.botNumber || global.owner[0] || '')
    }
  }
} else {
  // Ya hay sesión
  opcion = null
}

// ==================== START BOT ====================
async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState(authDir)
  const { version } = await fetchLatestBaileysVersion()
  
  const sock = makeWASocket({
    version,
    cachedGroupMetadata: cachedGroupMetadata(() => sock),
    logger,
    printQRInTerminal: false,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger)
    },
    browser: Browsers.macOS('Chrome'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    generateHighQualityLinkPreview: true
  })
  
  global.client = sock
  let pairingRequested = false
  
  sock.ev.on('creds.update', saveCreds)
  
  // Generar código de emparejamiento si eligió opción 2
  if (opcion === '2' && !state.creds.registered) {
    setTimeout(async () => {
      try {
        if (!state.creds.registered && phoneNumber) {
          const pairing = await sock.requestPairingCode(phoneNumber)
          const codeBot = pairing?.match(/.{1,4}/g)?.join('-') || pairing
          console.log('\n' + chalk.bold.white(chalk.bgMagenta(' Código de emparejamiento: ')) + ' ' + chalk.bold.white(codeBot))
          console.log(chalk.gray('WhatsApp → Dispositivos vinculados → Vincular con el número de teléfono\n'))
        }
      } catch (err) {
        console.log(chalk.red('Error al generar código:'), err.message || err)
      }
    }, 2500)
  }
  
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    // Mostrar QR si eligió opción 1
    if (qr && opcion === '1') {
      console.log(chalk.yellow('\nEscanea este QR en WhatsApp > Dispositivos vinculados:'))
      qrcode.generate(qr, { small: true })
    }
    
    // Fallback: si por alguna razón llega QR en modo pairing y aún no se pidió código
    if (qr && opcion === '2' && !pairingRequested && phoneNumber) {
      pairingRequested = true
      try {
        const code = await sock.requestPairingCode(phoneNumber)
        const codeBot = code?.match(/.{1,4}/g)?.join('-') || code
        console.log('\n' + chalk.bold.white(chalk.bgMagenta(' Código de emparejamiento: ')) + ' ' + chalk.bold.white(codeBot))
      } catch (e) {
        console.error(chalk.red('No se pudo generar el código:'), e.message)
      }
    }
    
    if (connection === 'open') {
      initSettings(normalizeJid(sock.user.id))
      
      console.log(chalk.greenBright('\n✅ Bot conectado correctamente\n'))
      
      const lids = await cargarLidsOwner(sock)
      if (!lids.length) {
        console.log(chalk.yellow('No se pudo averiguar el LID del owner automáticamente.'))
      }
      if (!global.__subsRestored) {
      global.__subsRestored = true
      restoreAllSubs(sock).catch(e => console.error('[SubBot restore]', e))
      }
      // ★ Torre de Control — arranca una sola vez
      if (!global.__panelStarted) {
        global.__panelStarted = true
        import('./panel-server.js')
          .then(({ startPanel }) => startPanel())
          .catch(e => console.error(chalk.red('[Torre de Control] Error:'), e.message))
      }

      // API independiente de Sub-Bots; panel-server.js permanece intacto.
      if (!global.__subBotApiStarted) {
        global.__subBotApiStarted = true
        import('./subbot-api.js')
          .then(({ startSubBotApi }) => startSubBotApi())
          .catch(e => console.error(chalk.red('[SubBot API] Error:'), e.message))
      }
    }
    
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode
      
      if (code === DisconnectReason.loggedOut) {
        console.log(chalk.red('Sesión cerrada desde el celular. Se borra la carpeta auth y hay que vincular otra vez. 🔒'))
        fs.rmSync(authDir, { recursive: true, force: true })
        opcion = null
        phoneNumber = ''
      } else {
        console.log(chalk.yellow(`Conexión cerrada (${code ?? 'desconocido'}), reconectando... 🔄`))
      }
      
      setTimeout(() => startBot().catch(e => console.error(e)), 3000)
    }
  })
  
  // ==================== EVENTOS ====================
  sock.ev.on('messages.upsert', ({ messages, type }) => {
    if (type !== 'notify') return
    for (const raw of messages) {
      if (raw.messageStubType) detectStub(sock, raw)
      handler(sock, raw).catch(e => console.error(chalk.red('❌ handler:'), e))
    }
  })
  
  sock.ev.on('messages.update', updates => antideleteEvent(sock, updates))
  
  sock.ev.on('group-participants.update', async update => {
    updateGroupParticipants(update)
    await welcomeEvent(sock, update)
    await detectParticipants(sock, update)
  })
  
  sock.ev.on('groups.update', async updates => {
    for (const update of updates) {
      if (update.id) updateGroupInfo(update)
      await detectGroup(sock, update)
    }
  })
  
  sock.ev.on('call', async calls => {
    const settings = global.db.data.settings[normalizeJid(sock.user?.id)]
    if (!settings?.anticall) return
    for (const call of calls) {
      if (call.status !== 'offer') continue
      await sock.rejectCall(call.id, call.from).catch(() => {})
      await sock.sendMessage(call.from, { text: '_No respondo llamadas._' }).catch(() => {})
    }
  })
}

startBot().catch(e => {
  console.error(e)
  process.exit(1)
})