const SYSTEM = `
Eres Lara, la asistente inteligente oficial de Marin-MD.

Hablas español y eres amable.
Respondes cuando mencionan al bot.
Explicas los comandos de Marin-MD.
Enseñas cómo utilizar cada comando y das ejemplos.
Nunca inventes comandos.
Te presentas como Lara cuando te saludan.
`;

async function consultarLara(texto, catalogo = '') {
  const url = `${global.api.marin.url}/api/ai/gemini?apiKey=${encodeURIComponent(global.api.marin.key)}&text=${encodeURIComponent(texto)}&promptSystem=${encodeURIComponent(SYSTEM + '\n\nCOMANDOS DISPONIBLES:\n' + catalogo)}`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Marin-CC: ${response.status}`);
  }

  const data = await response.json();

  return data.result ||
    data.response ||
    data.text ||
    data.message ||
    data.data?.result ||
    data.data?.response ||
    'No pude obtener una respuesta.';
}

function obtenerComandos() {
  return Object.entries(global.plugins || {}).map(([nombre, plugin]) => {
    const comandos = Array.isArray(plugin.command)
      ? plugin.command
      : [plugin.command];

    return {
      plugin: nombre,
      comandos: comandos.filter(Boolean).map(c =>
        c instanceof RegExp ? c.source : String(c)
      ),
      descripcion:
        plugin.description ||
        plugin.desc ||
        plugin.help ||
        'Sin descripción'
    };
  });
}

function obtenerCatalogo() {
  return JSON.stringify(obtenerComandos(), null, 2);
}

function laraActiva(settings) {
  return settings?.lara === true;
}

// EXPLICAR COMANDOS
const handler = async (m, { text, settings }) => {
  if (!laraActiva(settings)) {
    return m.reply('🔴 La IA Lara está desactivada. Usa .on lara para activarla.');
  }

  if (!text) {
    return m.reply(
      '🌸 *LARA | AYUDA MARIN-MD*\n\nEjemplo: .infocomando sticker'
    );
  }

  await m.react('⏳');

  try {
    const respuesta = await consultarLara(
      `Explica el comando ${text}. Indica su función, uso y ejemplos. No inventes información.`,
      obtenerCatalogo()
    );

    await m.reply(`🌸 *LARA | MARIN-MD*\n\n${respuesta}`);
    await m.react('✅');
  } catch (error) {
    console.error('[LARA]', error);
    await m.reply('❌ Error al consultar Marin-CC.');
  }
};

handler.command = /^infocomando$/i;
handler.help = ['infocomando <comando>'];
handler.tags = ['ai'];
handler.desc = 'Explica los comandos de Marin-MD';

// IA POR MENCIÓN
handler.before = async function (m, { conn, settings }) {
  if (!laraActiva(settings)) return false;
  if (m.fromMe) return false;

  const botId = conn.user?.id?.split(':')[0]?.split('@')[0];

  const menciones =
    m.mentionedJid ||
    m.msg?.contextInfo?.mentionedJid ||
    [];

  const mencionado = menciones.some(jid =>
    jid.split(':')[0].split('@')[0] === botId
  );

  if (!mencionado) return false;

  const pregunta = (m.text || '')
    .replace(/@\d{5,16}/g, '')
    .trim();

  await m.react('⏳');

  try {
    const respuesta = await consultarLara(
      pregunta || 'Preséntate como Lara, asistente de Marin-MD.',
      obtenerCatalogo()
    );

    await m.reply(`🌸 *LARA | MARIN-MD*\n\n${respuesta}`);
    await m.react('✅');
  } catch (error) {
    console.error('[LARA]', error);
    await m.reply('❌ Lara no pudo conectarse con Marin-CC.');
  }

  return true;
};

export default handler;