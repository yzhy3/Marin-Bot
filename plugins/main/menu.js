import fs from 'fs'
import { fileURLToPath } from 'url'
import os from 'os'

const banner = fileURLToPath(new URL('../../storage/img/menu.jpg', import.meta.url))


const descripcionesCategoria = {
  main: 'Muestra información del bot y sus comandos.',
  dl: 'Descarga contenido desde plataformas y redes sociales.',
  sticker: 'Crea y transforma stickers para WhatsApp.',
  bs: 'Busca aplicaciones, imágenes, canciones y contenido en internet.',
  eco: 'Consulta y administra monedas, diamantes, experiencia y economía.',
  host: 'Consulta información y herramientas del servidor.',
  socket: 'Administra los bots secundarios y sus conexiones.',
  tools: 'Utilidades y herramientas para el chat.',
  ai: 'Interactúa con herramientas de inteligencia artificial.',
  group: 'Administra la configuración y los miembros del grupo.',
  owner: 'Comandos de administración exclusivos del creador.',
  search: 'Busca información y contenido en diferentes servicios.',
  games: 'Juegos y comandos de entretenimiento.'
}

const tags = {
  main: 'INFOBOT ℹ️',
  dl: 'DESCARGAS 🚀',
  sticker: 'STICKER ❄️',
  bs: 'BUSCADORES 🔍',
  eco: 'ECONOMIA 🌱',
  host: 'BOXMINE ℹ️',
  socket: 'SOCKET 🌸',
  tools: 'TOOLS 🔨'
}


function ucapan() {
  const h = new Date().getHours()
  if (h >= 18) return 'Good night. 🌃'
  if (h >= 15) return 'Good afternoon. 🌇'
  if (h >= 10) return 'Good afternoon. 🌇'
  if (h >= 4) return 'Good morning. ⛅'
  return 'Hello.'
}

function clockString(ms) {
  const h = isNaN(ms) ? '--' : Math.floor(ms / 3600000)
  const m = isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60
  const s = isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60
  return [h, 'h ', m, 'm ', s, 's'].map(v => v.toString().padStart(2, '0')).join('')
}

const ownerName = () => [].concat(global.config?.owner)?.[0]?.name ?? 'Owner'


let handler = async (m, { conn, usedPrefix, user, chat }) => {
  try {
    m.react('🍂')
    
    const p = usedPrefix
    const name = user?.name || m.pushName || await conn.getName(m.sender)
    const platform = os.platform()
    const uptime = clockString(process.uptime() * 1000)
    const totalfeatures = Object.values(global.plugins || {}).filter(v => v.help && v.tags).length
    const totalreg = Object.keys(global.db?.data?.users || {}).length
    const rtotalreg = Object.values(global.db?.data?.users || {}).filter(u => u.registered).length
    const mode = global.opts?.self ? 'Private' : 'Public'
    const botName = global.config?.bot?.name || global.wm || 'Marin Kitagawa'
    const apimarin = global.api.marin.url
    const version = global.config?.bot?.version || '1.0.0'
    
    
    let help = Object.values(global.plugins || {})
      .filter(plugin => !plugin.disabled)
      .map(plugin => ({
        help: Array.isArray(plugin.help) ? plugin.help : [plugin.help],
        tags: Array.isArray(plugin.tags) ? plugin.tags : [plugin.tags],
        prefix: 'customPrefix' in plugin,
        diamond: plugin.diamond,
        premium: plugin.premium,
        desc: plugin.desc || (Array.isArray(plugin.tags) ? plugin.tags : [plugin.tags]).map(tag => descripcionesCategoria[tag]).find(Boolean) || 'Comando de Marin Bot.'
      }))
    
    for (let plugin of help) {
      if (plugin?.tags) {
        for (let tag of plugin.tags) {
          if (tag && !(tag in tags)) tags[tag] = tag
        }
      }
    }
    
    if (!chat?.nsfw) {
      delete tags.nsfw
      delete tags.ansfw
    }
    
    // Fuck World 
    const before = `
「 ${botName} ㊎ 」

🍄 ${ucapan()} @${m.sender.split('@')[0]}

  乂 \`U  S  E  R\`
  
≡ 🌴 \`Name :\` ${name}
≡ 🌱 \`Coins :\` ${user?.coins ?? 0}
≡ 🌾 \`Role :\` ${user?.role ?? 'Novato'}
≡ 🌷 \`Level :\` ${user?.level ?? 0}
≡ 🌿 \`Xp :\` ${user?.exp ?? 0}
≡ 💎 \`Diamonds :\` ${user?.diamonds ?? 0}
 
  乂 \`I  N  F  O\`
  
≡ \`Bot Name :\` ${botName}
≡ \`Platform :\` ${platform}
≡ \`Host :\` BoxMine ⭐️
≡ \`Api :\` ${apimarin}
≡ \`Type :\` NodeJs
≡ \`Creator :\` ${ownerName()}
≡ \`Baileys :\` Multi - Device
≡ \`Prefix :\` [ *${p}* ]
≡ \`Uptime :\` ${uptime}
≡ \`Bot status :\` ${mode}
≡ \`Database :\` ${rtotalreg} - ${totalreg}
≡ \`Version :\` ${version}
`
    
    
    
    const header = `乂 \`%category\`\n`
    const body = `\t◦  \`%cmd\` %isdiamond %isPremium%desc\n`
    const footer = `\n`
    const after = `\n${botName} | Powered By ${ownerName()}`
    
    let _text = [
      before,
      ...Object.keys(tags).map(tag => {
        return header.replace(/%category/g, tags[tag]) + '\n' + [
          ...help
          .filter(menu => menu.tags && menu.tags.includes(tag) && menu.help)
          .map(menu => {
            return menu.help.map(helpCmd => {
              return body
                .replace(/%cmd/g, menu.prefix ? helpCmd : p + helpCmd)
                .replace(/%isdiamond/g, menu.diamond ? '💎' : '')
                .replace(/%isPremium/g, menu.premium ? '🪙' : '')
                .replace(/%desc/g, menu.desc ? `\n     ↳ \`${menu.desc}\`` : '')
                .trim()
            }).join('\n')
          }),
          footer
        ].join('\n')
      }),
      after
    ].join('\n')
    
    const text = _text.trim()
    const mentions = [m.sender]
    
    const fkontak = {
      key: { participants: '0@s.whatsapp.net', remoteJid: 'status@broadcast', fromMe: false, id: 'Halo' },
      message: {
        contactMessage: {
          vcard: `BEGIN:VCARD\nVERSION:3.0\nN:${botName};Bot;;;\nFN:${botName.replace(/[^a-zA-Z0-9]/g, '')}\nTEL;waid=${m.sender.split('@')[0]}:${m.sender.split('@')[0]}\nEND:VCARD`
        }
      }
    };
    
    if (fs.existsSync(banner)) {
      await conn.sendMessage(m.chat, {
        image: fs.readFileSync(banner),
        caption: text,
        mentions
      }, { quoted: fkontak })
    } else {
      await conn.sendMessage(m.chat, {
        text,
        mentions
      }, { quoted: fkontak })
    }
    
  } catch (e) {
    console.error('[MENU] Error:', e)
    await conn.sendMessage(m.chat, { text: '❎ Lo sentimos, el menú tiene un error\n\n' + String(e) }, { quoted: m })
  }
}

handler.command = /^(menu|help|ayuda|comandos|menú|\?)$/i
handler.help = ['menu']
handler.tags = ['main']
handler.registered = true

export default handler