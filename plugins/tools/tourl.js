const extensiones = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'application/pdf': 'pdf'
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

  if (!res.ok || json?.status === false || !url || !/^https?:\\/\\//i.test(url)) {
    throw new Error(json?.message || json?.error || `Marin API: HTTP ${res.status}`)
  }

  return url
}

const handler = async (m, { text }) => {
  const media = m.quoted?.download ? m.quoted : m
  const mime = media.mimetype || media.msg?.mimetype || ''
  const tieneMedia = /^(image|video|audio)\\//i.test(mime) || mime === 'application/pdf' || media.mtype === 'stickerMessage'

  if (!tieneMedia || typeof media.download !== 'function') {
    return m.reply('Responde a una imagen, video, audio, sticker o documento con *.tourl*.')
  }

  await m.espera('Subiendo archivo...')
  try {
    const buffer = await media.download()
    if (!buffer?.length) throw new Error('No se pudo descargar el archivo.')

    const tipo = mime || 'image/webp'
    const ext = extensiones[tipo] || (tipo.startsWith('image/') ? 'png' : tipo.startsWith('video/') ? 'mp4' : tipo.startsWith('audio/') ? 'mp3' : 'bin')
    const nombre = media.fileName || media.msg?.fileName || `marin-${Date.now()}.${ext}`
    const url = await subirAMarin(buffer, nombre, tipo)

    await m.reply(`✅ *Archivo subido correctamente*\\n\\n🔗 ${url}`)
  } catch (e) {
    console.error('❌ tourl:', e)
    await m.reply(`No pude subir el archivo: ${e.message || 'error desconocido'}`)
    return false
  }
}

handler.command = ['tourl']
handler.help = ['tourl (responde a un archivo)']
handler.tags = ['tools']
handler.registered = true

export default handler
