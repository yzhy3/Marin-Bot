import { getBotSettings, isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

let handler = async (m, { conn, args }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())

  const config = getBotSettings(conn)
  const q = m.quoted || m
  const mime = q.mimetype || m.mimetype || ''

  if (!/image/.test(mime)) {
    return m.reply('- _Envía o responde a una imagen para cambiar la foto de perfil._')
  }

  const media = await q.download?.()
  if (!media) return m.reply('- _No se pudo descargar la imagen._')

  try {
    await conn.updateProfilePicture(conn.user.id, media)
    return m.reply(`- _Foto de perfil de *${config.namebot || config.namebot2}* actualizada._ ✅`)
  } catch (e) {
    console.error(e)
    return m.reply('- _No se pudo actualizar la foto de perfil._')
  }
}

handler.command = ['setimage', 'setpfp', 'setpp']
handler.tags = ['socket']
handler.help = ['setpfp']
handler.allowPrivate = true
handler.exp = 0

export default handler
