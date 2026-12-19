import { watchFile, unwatchFile } from 'fs'
import { fileURLToPath } from 'url'

global.owner = ['50764866337']

global.botNumber = ''


global.botName = 'Marin Kitagawa'
global.version = '1.0.0'
global.dev = 'lzzin.xyz'

global.prefixes = ['.', '!', '#', '/', '?', '*']

global.sessionName = './auth'

global.canal = {
  ch: '120363415145211181@newsletter',
  name: '𝑴𝒂𝒓𝒊𝒏 𝑪𝒉𝒂𝒏𝒏𝒆𝒍'
}


global.mess = {
  error: '_Ocurrió un error, inténtalo de nuevo._',
  owner: '_¡Solo mi creador puede utilizar este comando!_',
  group: '_¡Este comando solo puede ser utilizado en grupos!_',
  private: '_¡Este comando solo puede ser utilizado en chats privados!_',
  admin: '_¡Este comando solo puede ser utilizado por administradores!_',
  botAdmin: '_¡Debo ser administrador para poder ejecutar este comando!_',
  registered: '_¡Debes estar registrado para utilizar este comando!, registrate usando .reg nombre edad_',
  nsfw: '_¡El contenido nsfw está desactivado en este grupo!_',
  adult: '_¡Este contenido es solo para mayores de 18 años!_',
  antiprivate: '_¡Este bot no responde por privado!_'
}

global.messages = global.mess
global.msg = global.mess


global.reacciones = {
  wait: '⏳',
  success: '✅',
  error: '❌'
}


global.ia = {
  key: '', // <-- PON TU KEY DE GEMINI AQUÍ
  modelos: ['gemini-3.5-flash-lite'],
  groq: {
    key: '',
    modelos: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b']
  },
  cloudflare: {
    cuenta: '',
    token: ''
  }
}
global.lolhuman = {
key: 'f3d287226ae827c9504b6131'
}

global.api = {
 marin: { url: "https://marin-api.cc.cd", key: 'marin-bot'}
}


global.sticker = {
  packname: ({ grupo, usuario, cursiva }) => {
    const lines = []
    if (grupo) lines.push(` siga no insta @lzzin.xyz`)
    if (usuario) lines.push(`siga no insta @lzzin.xyz`)
    if (grupo || usuario) lines.push('')
    lines.push(`siga no insta @lzzin.xyz`)
    return lines.join('\n')
  },
  author: ''
}


global.config = {
  bot: {
    name: global.botName,
    version: global.version,
    number: global.botNumber
  },
  owner: global.owner.map(n => ({ name: global.dev, number: n })),
  prefixes: global.prefixes
}

global.botName = global.botName
global.packname = global.sticker.packname
global.author = global.sticker.author


let file = fileURLToPath(import.meta.url)
watchFile(file, () => {
  unwatchFile(file)
  console.log('♻️  settings.js recargado')
  import(`${file}?update=${Date.now()}`)
})
