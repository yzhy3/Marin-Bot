import { getBotSettings, isSocketOwner, socketOnlyMsg } from '../../lib/botSettings.js'

async function uploadMedia(fileBuffer, mime) {
  const formData = new FormData()
  const safeMime = mime || 'image/jpeg'
  const rawExt = safeMime.split('/')[1]?.split(';')[0] || 'jpg'
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt
  
  formData.append('file', new Blob([fileBuffer], { type: safeMime }), `upload.${ext}`)
  
  const res = await fetch(
    `${global.api.marin.url.replace(/\/+$/, '')}/api/tools/tourl?apiKey=${encodeURIComponent(global.api.marin.key)}`,
    {
      method: 'POST',
      body: formData
    }
  )
  
  const rawText = await res.text()
  let data = null
  
  try {
    data = JSON.parse(rawText)
  } catch {
    console.error('[uploadMedia] Respuesta no-JSON:', res.status, rawText.slice(0, 300))
    throw new Error('No se pudo subir el archivo')
  }
  
  if (!res.ok) {
    console.error('[uploadMedia] Error HTTP:', res.status, data)
    throw new Error('No se pudo subir el archivo')
  }
  
  const url =
    data?.data?.url ||
    data?.url ||
    data?.result?.url ||
    (typeof data?.result === 'string' && data.result.startsWith('http') ? data.result : null)
  
  if (!url) {
    console.error('[uploadMedia] JSON sin URL esperada:', data)
    throw new Error('No se pudo subir el archivo')
  }
  
  return url
}

let handler = async (m, { conn, args, text }) => {
  if (!isSocketOwner(m, conn)) return m.reply(socketOnlyMsg())
  
  const config = getBotSettings(conn)
  const value = (text || args.join(' ')).trim()
  
  if (!value && !m.quoted && !/image|video/.test(m.mimetype || '')) {
    return m.reply('- _Envía, responde una imagen/video o pasa una URL para el banner._')
  }
  
  if (value.startsWith('http')) {
    config.banner = value
    return m.reply(`- _Banner de *${config.namebot2}* actualizado._ ✅`)
  }
  
  const q = m.quoted || m
  const mime = q.mimetype || m.mimetype || ''
  if (!/image\/(png|jpe?g|gif|webp)|video\/mp4/.test(mime)) {
    return m.reply('- _Responde a una imagen o video válido._')
  }
  
  const media = await q.download?.()
  if (!media) return m.reply('- _No se pudo descargar el archivo._')
  
  try {
    const link = await uploadMedia(media, mime)
    config.banner = link
    return m.reply(`- _Banner de *${config.namebot2}* actualizado._ ✅`)
  } catch (e) {
    console.error(e)
    return m.reply('- _No se pudo subir el banner._')
  }
}

handler.command = ['setbanner', 'setmenubanner']
handler.tags = ['socket']
handler.help = ['setbanner']
handler.allowPrivate = true
handler.exp = 0

export default handler