const segundo = 1000
const minuto = 60 * 1000
const hora = 60 * minuto

export const economia = {
  registro: { monedas: 500, diamantes: 10 },
  
  hourly: { monedas: [40, 80], diamantes: [0, 1], exp: [15, 30], espera: 1 * hora },
  daily: { monedas: [450, 750], diamantes: [3, 20], exp: [120, 180], espera: 24 * hora },
  weekly: { monedas: [2500, 4000], diamantes: [15, 25], exp: [600, 900], espera: 7 * 24 * hora },
  work: { monedas: [90, 170], exp: [20, 30], espera: 1 * hora },
  mine: { monedas: [120, 240], exp: [25, 35], espera: 90 * minuto },
  mine2: { exp: [70, 120], espera: 90 * minuto },
  mine3: { diamantes: [2, 3], espera: 2 * hora },
  
  rob: {
    probabilidad: 0.48,
    porcentaje: [0.08, 0.18],
    maximo: 900,
    minimoVictima: 300,
    multa: [150, 300],
    exp: 15,
    espera: 2 * hora
  },
  
  banco: { minimo: 200, comision: 0.05 },
  transferMonedas: { minimo: 100, comision: 0.05 },
  
  apuestaMinima: 100,
  
  acertijo: { monedas: 60 },
  cancion: { monedas: 80 },
  
  ttt: {
    apuestaMinima: 100,
    turno: 1 * minuto,
    botEspera: 15 * minuto,
    expBot: 5,
    bot: {
      facil: 15,
      normal: 50,
      imposible: 150
    }
  },
  uno: {
    monedasPorJugador: 50,
    exp: 25,
    espera: 15 * minuto,
    turno: 2 * minuto,
    sala: 5 * minuto
  },
  
  impostor: {
    monedasImpostor: 300,
    monedasInocentes: 100,
    exp: 40,
    turno: 45 * segundo,
    voto: 45 * segundo,
    sala: 3 * minuto
  },
  
  expComando: 2,
  expApuesta: 5,
  expRetoGanado: 10,
  
  nivel: {
    base: 100,
    factor: 6,
    monedasPorNivel: 50,
    diamantes: 1,
    diamantesCada5: 3
  }
}

export const precios = {
  descarga: 1,
  videoYoutube: 3,
  nsfw: 1,
  iaImagen: 2,
  stickers: 1
}

const plural = n => n === 1 ? '' : 's'

export const mensajeCobro = precio => `- _¡Pagaste *${precio}* diamante${plural(precio)}!_ 💎`
export const mensajeSinDiamantes = () => '- _¡Se agotaron tus diamantes!_ 💎'

export const mensajeCobroMonedas = precio => `- _¡Pagaste *${precio}* moneda${plural(precio)}!_ 🪙`
export const mensajeSinMonedas = () => '- _¡Se agotaron tus monedas!_ 🪙'

export const precioDe = (plugin, m, ctx) =>
  (typeof plugin.diamonds === 'function' ? plugin.diamonds(m, ctx) : plugin.diamonds) || 0

export const siHayTexto = precio => (m, { text }) => text?.trim() ? precio : 0

export const azar = v => Array.isArray(v) ? Math.floor(Math.random() * (v[1] - v[0] + 1)) + v[0] : v

export function processEconomy(user, cobro, p = '.') {
  if (cobro.coins && user.coins < cobro.coins) return mensajeSinMonedas()
  if (cobro.diamonds && user.diamonds < cobro.diamonds) return mensajeSinDiamantes()
  
  if (cobro.coins) user.coins -= cobro.coins
  if (cobro.diamonds) user.diamonds -= cobro.diamonds
  return null
}

export function refund(user, cobro) {
  if (cobro.coins) user.coins += cobro.coins
  if (cobro.diamonds) user.diamonds += cobro.diamonds
}
