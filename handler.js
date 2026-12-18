import fs from 'fs'
import path from 'path'
import chalk from 'chalk'
import { areJidsSameUser } from '@whiskeysockets/baileys'
import { fileURLToPath, pathToFileURL } from 'url'

import { initUser, initChat, initSettings, cuentaVacia, guardarNombre } from './lib/database.js'
import { smsg, formatTime, descargando, mensajeDescargando } from './lib/simple.js'
import { logMessage } from './lib/consola.js'
import { addExp, mensajeNivel } from './lib/level.js'
import { normalizeJid } from './lib/helpers/jid.js'
import { validatePlugin } from './lib/pluginValidator.js'
import { economia, processEconomy, refund, precioDe, mensajeCobro, mensajeCobroMonedas } from './lib/economia.js'

import { storeMessage } from './lib/events/antidelete.js'
import antilinkEvent from './lib/events/antilink.js'
import antispamEvent from './lib/events/antispam.js'

const escapar = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const esOnBot = text => {
  const prefijos = global.config.prefixes.map(escapar).join('|')
  return new RegExp(`^\\s*(${prefijos})\\s*(on|enable)\\s+bot\\s*$`, 'i').test(text || '')
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pluginsDir = path.join(__dirname, 'plugins')

global.plugins = {}

const listPlugins = (dir = pluginsDir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return listPlugins(full)
    return entry.name.endsWith('.js') ? [full] : []
  })

const pluginName = file => path.relative(pluginsDir, file).replace(/\\/g, '/')

async function loadPlugin(file) {
  const name = pluginName(file)
  try {
    const mod = await import(`${pathToFileURL(file).href}?v=${Date.now()}`)
    const plugin = mod.default
    if (typeof plugin !== 'function') throw new Error('debe exportar por defecto una función handler')
    if (!plugin.command) throw new Error('le falta handler.command')
    global.plugins[name] = plugin
  } catch (e) {
    delete global.plugins[name]
    console.error(chalk.red(`❌ Plugin ${name}: ${e.message}`))
  }
}

export async function loadPlugins() {
  for (const file of listPlugins()) await loadPlugin(file)
  console.log(chalk.green(`${Object.keys(global.plugins).length} plugins cargados ✔️`))

  try {
    const timers = new Map()
    fs.watch(pluginsDir, { recursive: true }, (_, filename) => {
      if (!filename || !filename.endsWith('.js')) return
      clearTimeout(timers.get(filename))
      timers.set(filename, setTimeout(async () => {
        const file = path.join(pluginsDir, filename)
        if (fs.existsSync(file)) {
          await loadPlugin(file)
          console.log(chalk.yellow(`♻️  Plugin recargado: ${filename}`))
        } else {
          delete global.plugins[pluginName(file)]
        }
      }, 200))
    })
  } catch {}
}

function matchCommand(plugin, command) {
  const test = c => {
    if (c instanceof RegExp) {
      c.lastIndex = 0
      return c.test(command)
    }
    return c === command
  }
  const c = plugin.command
  return Array.isArray(c) ? c.some(test) : test(c)
}

const reacciones = ['😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘', '😋', '😜', '🤪', '🌟', '🤓', '😎', '🤩', '🥳', '😏', '💫', '🥺', '😭', '😤', '🤯', '😳', '😱', '🤗', '🤔', '🫣', '🤭', '🤖', '🍭', '🤫', '😐', '😬', '🙄', '😴', '🥴', '🤑', '🤠', '😈', '👻', '😺', '😹', '😻', '🫶', '👍', '✌️', '🙏', '🫂', '🗿', '✨', '⚡', '🔥', '🌈', '❤️', '💜', '🖤', '💔', '💕', '💋', '👑', '🍟', '🍓', '🌸']
const regexReaccion = /(ción|dad|aje|oso|izar|mente|pero|tion|age|ous|ate|and|but|ify|ai|yuki|a|s)/i
const lastReaction = new Map()

function maybeReact(m, chat) {
  if (!chat.reaction || m.fromMe || !regexReaccion.test(m.text || '')) return
  const now = Date.now()
  if (now - (lastReaction.get(m.chat) ?? 0) < 5000) return
  lastReaction.set(m.chat, now)
  m.react(reacciones[Math.floor(Math.random() * reacciones.length)])
}

export async function handler(sock, raw) {
  try {
    if (!raw?.message || raw.key?.remoteJid === 'status@broadcast') return

    const m = await smsg(sock, raw)
    if (!m) return

    // Resolver identidades PN/LID para que cada socket se compare con
    // el mismo identificador que se guarda en chats.primaryBot.
    const socketJids = targetSock => {
      const ids = [targetSock?.user?.id, targetSock?.user?.lid].filter(Boolean)
      const resolved = ids.flatMap(id => [
        normalizeJid(id),
        normalizeJid(m.pn?.(id))
      ])
      return new Set(resolved.filter(Boolean))
    }

    const botJids = socketJids(sock)
    const mainSock = global.client
    const mainJids = socketJids(mainSock)
    const botJid = normalizeJid(m.pn?.(sock.user?.id) || sock.user?.id)
    const settings = initSettings(botJid || normalizeJid(sock.user?.id))
    const chat = initChat(m.chat)

    // La selección es independiente para cada grupo.
    // Si el Sub-Bot elegido no está conectado, el principal recupera el control.
    if (m.isGroup) {
      const selectedBotJid = normalizeJid(chat.primaryBot || mainSock?.user?.id)
      const activeSockets = [
        mainSock,
        ...(global.conns || []).filter(sub => sub?.isSubBot)
      ].filter(targetSock => targetSock?.user?.id)

      // Comparar identidades PN/LID con la utilidad de Baileys.
      // Los JID literales pueden ser distintos aunque representen al mismo usuario.
      const sameBot = (a, b) => {
        if (!a || !b) return false
        try { return areJidsSameUser(a, b) } catch { return normalizeJid(a) === normalizeJid(b) }
      }
      const selectedSocket = selectedBotJid
        ? activeSockets.find(targetSock =>
            [targetSock.user?.id, targetSock.user?.lid]
              .filter(Boolean)
              .some(id => sameBot(id, selectedBotJid))
          )
        : null

      // Si el seleccionado se desconectó, el bot principal recupera el grupo.
      const effectiveSocket = selectedSocket || mainSock
      if (sock !== effectiveSocket) return
    }

    if (m.pushName && !m.fromMe) guardarNombre(m.sender, m.pushName)
    let user = global.db.data.users[m.sender] || cuentaVacia()

    storeMessage(raw)
    if (settings.autoread && !m.fromMe) {
      await sock.readMessages([m.key]).catch(() => {})
    }

    await logMessage(m)

    if (global.db.data.users[m.sender]?.banned && !m.isOwner) return
    if (settings.self && !m.isOwner) return

    if (m.isGroup && chat.bot === false && !((m.isOwner || m.isAdmin) && esOnBot(m.text))) return

    if (m.isGroup && chat.muted?.[m.sender] && m.isBotAdmin && !m.isAdmin && !m.isOwner) {
      await sock.sendMessage(m.chat, { delete: m.key }).catch(() => {})
      return
    }

    if (await antilinkEvent(sock, m)) return
    if (await antispamEvent(sock, m)) return

    if (m.isGroup && chat.modoadmin && !m.isAdmin && !m.isOwner) return

    for (const plugin of Object.values(global.plugins)) {
      if (typeof plugin.before !== 'function') continue
      try {
        if (await plugin.before.call(sock, m, { conn: sock, user, chat, settings })) return
      } catch (e) {
        console.error(chalk.red('❌ Error en before:'), e)
      }
    }

    const body = (m.text || '').trim()
    if (!body) return

    const usedPrefix = global.config.prefixes.find(p => body.startsWith(p))
    if (!usedPrefix) {
      maybeReact(m, chat)
      return
    }

    const match = body.slice(usedPrefix.length).trim().match(/^(\S+)\s*([\s\S]*)$/)
    if (!match) return

    const command = match[1].toLowerCase()
    const text = match[2].trim()
    const args = text ? text.split(/\s+/) : []

    const plugin = Object.values(global.plugins).find(p => matchCommand(p, command))
    if (!plugin) return
    user = initUser(m.sender)

    const error = validatePlugin({ plugin, m, user, chat, settings, usedPrefix })
    if (error) return m.reply(error)

    if (plugin.descarga && descargando.has(m.sender)) return m.reply(mensajeDescargando)

    const cd = plugin.cooldown
    const prevStamp = cd ? user[cd.key] || 0 : 0
    if (cd) {
      const diff = cd.time - (Date.now() - prevStamp)
      if (diff > 0) {
        return m.reply(cd.message ? cd.message(diff) : `Espera ${formatTime(diff)} 😴`)
      }
    }

    const cobro = { coins: plugin.coins || 0, diamonds: precioDe(plugin, m, { text, args, command }) }
    const ecoError = processEconomy(user, cobro, usedPrefix)
    if (ecoError) return m.reply(ecoError)

    if (cd) user[cd.key] = Date.now()

    const undo = () => {
      refund(user, cobro)
      if (cd) user[cd.key] = prevStamp
    }

    let result
    if (plugin.descarga) descargando.add(m.sender)
    try {
      result = await plugin.call(sock, m, {
        conn: sock,
        text,
        args,
        usedPrefix,
        command,
        user,
        chat,
        settings,
        isAdmin: m.isAdmin,
        isBotAdmin: m.isBotAdmin,
        isOwner: m.isOwner,
        groupMetadata: m.groupMetadata,
        participants: m.participants
      })
    } catch (e) {
      undo()
      if (m.reaccionando) m.react(global.reacciones?.error ?? '❌')
      console.error(chalk.red(`❌ Error en ${usedPrefix}${command}:`), e)
      return m.reply(global.messages.error).catch(() => {})
    } finally {
      if (plugin.descarga) descargando.delete(m.sender)
    }

    if (m.reaccionando) {
      await m.react(result === false ? (global.reacciones?.error ?? '❌') : (global.reacciones?.success ?? '✅'))
    }

    if (result === false) return undo()

    if (cobro.coins) await m.reply(mensajeCobroMonedas(cobro.coins))
    if (cobro.diamonds) await m.reply(mensajeCobro(cobro.diamonds))

    const exp = plugin.exp ?? economia.expComando
    if (chat.autolevelup) {
      const lvl = addExp(user, exp)
      if (lvl?.levelUp) await m.reply(mensajeNivel(user, lvl))
    } else {
      user.exp += exp
    }
  } catch (e) {
    console.error('❌ Error handler:', e)
  }
}