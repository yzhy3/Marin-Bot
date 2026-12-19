const extensiones = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
}

async function subirAMarin(buffer, nombre, mime) {
  const config = global.api?.marin
  if (!config?.url || !config?.key) {
    throw new Error('La API Marin no está configurada en settings.js')
  }

  const endpoint = new URL('/api/tools/tourl', config.url)
  endpoint.searchParams.set('apiKey', config.key)

  const form = new FormData()
  form.append('file', new Blob([buffer], { type: mime }), nombre)

  const res = await fetch(endpoint, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(120_000)
  })

  const json = await res.json().catch(() => ({}))
  const url = json?.result?.files?.[0]?.url || json?.result?.url || json?.url

  if (!res.ok || json?.status === false || !url || !/^https?:\/\//i.test(url)) {
    throw new Error(json?.message || json?.error || `Marin API: HTTP ${res.status}`)
  }

  return url
}

const handler = async (m, { text }) => {
  const media = m.quoted?.download ? m.quoted : m
  const mime = media.mimetype || media.msg?.mimetype || ''
  const esSticker = media.mtype === 'stickerMessage' || media.msg?.mimetype === 'image/webp'
  const esImagen = mime.startsWith('image/') || esSticker

  if (!esImagen || typeof media.download !== 'function') {
    return m.reply('Responde a una imagen o sticker con *.tourl*.')
  }

  await m.espera('Subiendo archivo...')
  try {
    const buffer = await media.download()
    if (!buffer?.length) throw new Error('No se pudo descargar el archivo.')

    const tipo = mime.startsWith('image/') ? mime : 'image/webp'
    const ext = extensiones[tipo] || 'png'
    const nombre = media.fileName || media.msg?.fileName || `marin-${Date.now()}.${ext}`
    const url = await subirAMarin(buffer, nombre, tipo)

    await m.reply(`✅ *Archivo subido correctamente*\n\n🔗 ${url}`)
  } catch (e) {
    console.error('❌ tourl:', e)
    await m.reply(`No pude subir el archivo: ${e.message || 'error desconocido'}`)
    return false
  }
}

handler.command = ['tourl']
handler.help = ['tourl']
handler.desc = 'Convierte imágenes y stickers en enlaces públicos.'
handler.tags = ['tools']
handler.registered = true

export default handler
