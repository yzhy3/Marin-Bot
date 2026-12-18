let handler = async (m, { conn, text }) => {
  const enlace = text?.trim() || m.quoted?.text?.trim()

  if (!enlace) {
    return m.reply('《✧》 Envía el enlace de un canal.\n\nEjemplo: .jid https://whatsapp.com/channel/0029XXXXXXXXXXXX')
  }

  const match = enlace.match(/(?:whatsapp\.com\/channel\/)?([A-Za-z0-9]{20,})/)
  if (!match) {
    return m.reply('《✧》 El enlace o código del canal no es válido.')
  }

  const inviteCode = match[1]

  try {
    const metadata = await conn.newsletterMetadata('invite', inviteCode)

    if (!metadata?.id) {
      return m.reply('《✧》 No se pudo obtener el JID de ese canal. Verifica que el enlace sea correcto.')
    }

    const respuesta = [
      '《✧》 *INFORMACIÓN DEL NEWSLETTER*',
      '',
      `» Nombre: *${metadata.name || 'Sin nombre'}*`,
      `» JID: \`${metadata.id}\``,
      `» Código: \`${inviteCode}\``
    ].join('\n')

    await conn.sendMessage(m.chat, { text: respuesta }, { quoted: m })
  } catch (e) {
    console.error('Error obteniendo newsletter:', e)
    await m.reply('《✧》 No se pudo consultar el canal. Comprueba el enlace e inténtalo de nuevo.')
  }
}

handler.command = ['jid']
handler.help = ['jid <enlace del canal>']
handler.tags = ['tools']

export default handler
