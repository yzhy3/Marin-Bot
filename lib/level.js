import { economia } from './economia.js'

const cfg = economia.nivel

export const rolesByLevel = [
  { level: 1, role: 'Novato I' },
  { level: 2, role: 'Novato II' },
  { level: 3, role: 'Aprendiz I' },
  { level: 4, role: 'Aprendiz II' },
  { level: 5, role: 'Iniciado' },
  { level: 6, role: 'Explorador I' },
  { level: 8, role: 'Explorador II' },
  { level: 10, role: 'Experto I' },
  { level: 12, role: 'Experto II' },
  { level: 15, role: 'Veterano I' },
  { level: 18, role: 'Veterano II' },
  { level: 20, role: 'Maestro I' },
  { level: 23, role: 'Maestro II' },
  { level: 26, role: 'Elite I' },
  { level: 28, role: 'Elite II' },
  { level: 30, role: 'Leyenda I' },
  { level: 35, role: 'Leyenda II' },
  { level: 40, role: 'Gran Maestro' },
  { level: 45, role: 'Campeon' },
  { level: 50, role: 'Titan' },
  { level: 60, role: 'Mitico' },
  { level: 75, role: 'Inmortal' },
  { level: 90, role: 'Soberano' },
  { level: 100, role: 'Dios del Servidor' }
]

export function getNeedExp(level) {
  return Math.floor(cfg.base + cfg.factor * (level ** 1.75))
}

export function getRole(level) {
  return rolesByLevel.filter(r => level >= r.level).pop()?.role ?? 'Novato I'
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
    `- _¡Subiste al nivel *${user.level}*!_`,
    `- _Ganaste *${lvl.monedas}* monedas y *${lvl.diamantes}* diamantes._`
  ]
  if (lvl.role) lineas.push(`- _Nuevo rol: *${lvl.role}*_`)
  return lineas.join('\n')
}