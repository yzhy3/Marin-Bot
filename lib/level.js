import { economia } from './economia.js'

const cfg = economia.nivel

export const rolesByLevel = [
  { level: 1, role: '🥊 𝓝𝓸𝓿𝓪𝓽𝓸 Ⅰ 🥊' },
  { level: 2, role: '🥊 𝓝𝓸𝓿𝓪𝓽𝓸 Ⅱ 🥊' },
  { level: 3, role: '⚔️ 𝓐𝓹𝓻𝓮𝓷𝓭𝓲𝔃 Ⅰ ⚔️' },
  { level: 4, role: '⚔️ 𝓐𝓹𝓻𝓮𝓷𝓭𝓲𝔃 Ⅱ ⚔️' },
  { level: 5, role: '🔥 𝓘𝓷𝓲𝓬𝓲𝓪𝓭𝓸 🔥' },
  { level: 6, role: '🧭 𝓔𝔁𝓹𝓵𝓸𝓻𝓪𝓭𝓸𝓻 Ⅰ 🧭' },
  { level: 8, role: '🧭 𝓔𝔁𝓹𝓵𝓸𝓻𝓪𝓭𝓸𝓻 Ⅱ 🧭' },
  { level: 10, role: '⚡ 𝓔𝔁𝓹𝓮𝓻𝓽𝓸 Ⅰ ⚡' },
  { level: 12, role: '⚡ 𝓔𝔁𝓹𝓮𝓻𝓽𝓸 Ⅱ ⚡' },
  { level: 15, role: '🛡️ 𝓥𝓮𝓽𝓮𝓻𝓪𝓷𝓸 Ⅰ 🛡️' },
  { level: 18, role: '🛡️ 𝓥𝓮𝓽𝓮𝓻𝓪𝓷𝓸 Ⅱ 🛡️' },
  { level: 20, role: '🥋 𝓜𝓪𝓮𝓼𝓽𝓻𝓸 Ⅰ 🥋' },
  { level: 23, role: '🥋 𝓜𝓪𝓮𝓼𝓽𝓻𝓸 Ⅱ 🥋' },
  { level: 26, role: '💠 𝓔́𝓵𝓲𝓽𝓮 Ⅰ 💠' },
  { level: 28, role: '💠 𝓔́𝓵𝓲𝓽𝓮 Ⅱ 💠' },
  { level: 30, role: '🐉 𝓛𝓮𝔂𝓮𝓷𝓭𝓪 Ⅰ 🐉' },
  { level: 35, role: '🐉 𝓛𝓮𝔂𝓮𝓷𝓭𝓪 Ⅱ 🐉' },
  { level: 40, role: '⛩️ 𝓖𝓻𝓪𝓷 𝓜𝓪𝓮𝓼𝓽𝓻𝓸 ⛩️' },
  { level: 45, role: '🏆 𝓒𝓪𝓶𝓹𝓮𝓸́𝓷 🏆' },
  { level: 50, role: '🦾 𝓣𝓲𝓽𝓪́𝓷 🦾' },
  { level: 60, role: '🔮 𝓜𝓲́𝓽𝓲𝓬𝓸 🔮' },
  { level: 75, role: '🌌 𝓘𝓷𝓶𝓸𝓻𝓽𝓪𝓵 🌌' },
  { level: 90, role: '👑 𝓢𝓸𝓫𝓮𝓻𝓪𝓷𝓸 👑' },
  { level: 100, role: '✨ 𝓓𝓲𝓸𝓼 𝓭𝓮𝓵 𝓢𝓮𝓻𝓿𝓲𝓭𝓸𝓻 ✨' }
]

export function getNeedExp(level) {
  return cfg.base + cfg.factor * level ** 2
}

export function getRole(level) {
  return rolesByLevel.filter(r => level >= r.level).pop()?.role ?? '🥊 𝓝𝓸𝓿𝓪𝓽𝓸 Ⅰ 🥊'
}

export function addExp(user, amount = 0) {
  user.exp += amount
  return subirNivel(user)
}

export function subirNivel(user) {
  let niveles = 0, monedas = 0, diamantes = 0
  while (user.exp >= getNeedExp(user.level)) {
    user.exp -= getNeedExp(user.level)
    user.level++
    niveles++
    monedas += cfg.monedasPorNivel * user.level
    diamantes += user.level % 5 === 0 ? cfg.diamantesCada5 : cfg.diamantes
  }

  if (!niveles) return null

  user.coins += monedas
  user.diamonds += diamantes

  const newRole = getRole(user.level)
  const roleChanged = user.role !== newRole
  user.role = newRole

  return {
    levelUp: true,
    niveles,
    monedas,
    diamantes,
    role: roleChanged ? newRole : null
  }
}

export function mensajeNivel(user, lvl) {
  const lineas = [
    `╭───〔 🎉 *¡𝓢𝓤𝓑𝓘𝓢𝓣𝓔 𝓓𝓔 𝓝𝓘𝓥𝓔𝓛!* 🎉 〕───╮`,
    `│ 🔥 _Nivel actual:_ *${user.level}*`,
    `│ 🪙 _Monedas ganadas:_ *+${lvl.monedas}*`,
    `│ 💎 _Diamantes ganados:_ *+${lvl.diamantes}*`
  ]
  if (lvl.role) {
    lineas.push(`│ 🏅 _Nuevo rango:_ *${lvl.role}*`)
  }
  lineas.push(`╰────────────────────────────╯`)
  return lineas.join('\n')
}