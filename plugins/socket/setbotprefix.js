import { getBotSettings, isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args, text, usedPrefix, command }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const config = getBotSettings(conn)
  const value = (text || args.join(' ')).trim()
  const defaultPrefix = [...(global.config?.prefixes || ['.', '!', '#', '/'])]

  const listaActual = () => {
    if (config.prefijo === 1 || config.prefijo === 'noprefix') return '`sin prefijos`'
    if (config.prefijo == null) return defaultPrefix.map(p => `\`${p}\``).join(', ')
    const arr = Array.isArray(config.prefijo) ? config.prefijo : [config.prefijo]
    return arr.map(p => `\`${p}\``).join(', ')
  }

  if (!value) {
    return m.reply(
      `- _Prefijos del socket_\n\n` +
      `> Multi: *${usedPrefix + command} !/.+-#*\n` +
      `> Reset: *${usedPrefix + command} reset*\n` +
      `> Sin prefijo: *${usedPrefix + command} noprefix*\n\n` +
      `- _Actual:_ ${listaActual()}\n\n` +
      `_Nota: el handler principal usa global.prefixes. Este valor queda guardado por bot para menús/info._`
    )
  }

  if (value.toLowerCase() === 'reset') {
    config.prefijo = null
    return m.reply(`- _Prefijos restaurados a los globales:_ ${defaultPrefix.map(p => `\`${p}\``).join(' ')}`)
  }

  if (value.toLowerCase() === 'noprefix') {
    config.prefijo = 1
    return m.reply('- _Modo sin prefijos guardado para este socket._ ✅')
  }

  // símbolos / emojis como prefijos (sin letras)
  const chars = [...value].filter(g => !/^[a-zA-Z0-9]$/.test(g))
  const lista = [...new Set(chars)]

  if (!lista.length) {
    return m.reply('- _No hay prefijos válidos. Usa símbolos o emojis._')
  }
  if (lista.length > 6) {
    return m.reply('- _Máximo 6 prefijos._')
  }

  config.prefijo = lista
  return m.reply(`- _Prefijos del socket:_ ${lista.map(p => `\`${p}\``).join(' ')} ✅`)
}

handler.command = ['setbotprefix', 'setprefix']
handler.tags = ['socket']
handler.help = ['setbotprefix <símbolos|reset|noprefix>']
handler.allowPrivate = true
handler.exp = 0

export default handler
