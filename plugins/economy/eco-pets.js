import {
  PET_EGG_PRICE,
  PET_RARITIES,
  initPets,
  getActivePet,
  updatePetDecay,
  rollPet,
  rarityOf,
  expToNext,
  addPetExp
} from '../../lib/pets.js'

const money = n => Number(n || 0).toLocaleString('en-US')
const getPetByInput = (user, input) => {
  if (!input) return null
  const value = input.trim().toLowerCase()
  return user.pets.find((pet, index) =>
    String(index + 1) === value ||
    pet.id.toLowerCase() === value ||
    pet.name.toLowerCase() === value
  )
}
const cooldown = (user, key, ms) => {
  const left = ms - (Date.now() - (Number(user[key]) || 0))
  return left > 0 ? left : 0
}
const timeLeft = ms => {
  const minutes = Math.ceil(ms / 60000)
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`
}

let handler = async (m, { user, text, command }) => {
  initPets(user)
  const input = (text || '').trim()
  const active = getActivePet(user)

  if (['petshop', 'mascotas'].includes(command)) {
    const chances = PET_RARITIES.map(r => `• ${r.color} *${r.name}:* ${r.chance}%`).join('\n')
    return m.reply([
      '🥚 *TIENDA DE MASCOTAS*',
      '',
      `Huevo misterioso: *${money(PET_EGG_PRICE.coins)}* monedas + *${PET_EGG_PRICE.diamonds}* diamantes.`,
      'Compra con *.petegg* y ábrelo con *.hatch*.',
      '',
      '*Probabilidades del huevo:*',
      chances,
      '',
      `Tienes *${user.petEggs}* huevo(s).`
    ].join('\n'))
  }

  if (['petegg', 'comprarhuevo'].includes(command)) {
    if (user.coins < PET_EGG_PRICE.coins || user.diamonds < PET_EGG_PRICE.diamonds) {
      return m.reply(`Necesitas ${money(PET_EGG_PRICE.coins)} monedas y ${PET_EGG_PRICE.diamonds} diamantes. Tienes ${money(user.coins)} monedas y ${money(user.diamonds)} diamantes.`)
    }
    user.coins -= PET_EGG_PRICE.coins
    user.diamonds -= PET_EGG_PRICE.diamonds
    user.petEggs++
    return m.reply(`🥚 ¡Compraste un huevo misterioso!\n\nHuevos disponibles: *${user.petEggs}*.`)
  }

  if (['hatch', 'abrirhuevo', 'eclosionar'].includes(command)) {
    if (!user.petEggs) return m.reply('No tienes huevos. Compra uno con *.petegg*.')
    const pet = rollPet()
    user.petEggs--
    user.pets.push(pet)
    if (!user.activePet) user.activePet = pet.id
    const rarity = rarityOf(pet.rarity)
    return m.reply(`🥚✨ *¡TU HUEVO HA ECLOSIONADO!*\n\n${pet.emoji} *${pet.name}*\nRareza: ${rarity.color} *${rarity.name}*\nNivel: *1*\n\n${user.activePet === pet.id ? 'Es tu mascota activa.' : 'Usa *.petactive ' + user.pets.length + '* para activarla.'}`)
  }

  if (['pets', 'mismascotas'].includes(command)) {
    if (!user.pets.length) return m.reply('Todavía no tienes mascotas. Compra un huevo con *.petegg* y usa *.hatch*.')
    const lines = user.pets.map((pet, i) => {
      updatePetDecay(pet)
      const rarity = rarityOf(pet.rarity)
      return `${i + 1}. ${pet.emoji} *${pet.name}* — ${rarity.color} ${rarity.name} — Nv. ${pet.level}${pet.id === user.activePet ? ' 👑 ACTIVA' : ''}`
    })
    return m.reply(`🐾 *TU COLECCIÓN (${user.pets.length})*\n\n${lines.join('\n')}\n\nUsa *.petactive número* para cambiar tu mascota activa.`)
  }

  if (['petactive', 'activarmascota'].includes(command)) {
    const pet = getPetByInput(user, input)
    if (!pet) return m.reply('Indica el número o nombre de una mascota de *.pets*.')
    user.activePet = pet.id
    updatePetDecay(pet)
    return m.reply(`👑 Ahora tu mascota activa es ${pet.emoji} *${pet.name}*.`)
  }

  if (['petfeed', 'alimentar'].includes(command)) {
    if (!active) return m.reply('No tienes una mascota activa. Usa *.pets* para revisar tu colección.')
    updatePetDecay(active)
    if (active.hunger >= 100) return m.reply(`${active.emoji} *${active.name}* no tiene hambre.`)
    const cost = 100
    if (user.coins < cost) return m.reply(`Necesitas *${cost}* monedas para comprar comida.`)
    user.coins -= cost
    active.hunger = Math.min(100, active.hunger + 35)
    active.lastCare = Date.now()
    return m.reply(`🍖 Alimentaste a ${active.emoji} *${active.name}*.\nHambre: *${active.hunger}/100*\nPagaste: *${cost}* monedas.`)
  }

  if (['petplay', 'jugarpet'].includes(command)) {
    if (!active) return m.reply('No tienes una mascota activa.')
    updatePetDecay(active)
    const wait = cooldown(user, 'lastPetPlay', 30 * 60 * 1000)
    if (wait) return m.reply(`Tu mascota necesita descansar. Vuelve en *${timeLeft(wait)}*.`)
    if (active.hunger < 15) return m.reply(`🍖 ${active.name} tiene demasiada hambre para jugar. Usa *.petfeed*.`)
    active.happiness = Math.min(100, active.happiness + 25)
    active.hunger = Math.max(0, active.hunger - 8)
    const levels = addPetExp(active, 15)
    user.lastPetPlay = Date.now()
    return m.reply(`🎾 Jugaste con ${active.emoji} *${active.name}*.\nFelicidad: *${active.happiness}/100*\nExperiencia: *+15 XP*.${levels ? `\n🎉 ¡Subió ${levels} nivel(es)! Ahora es nivel *${active.level}*.` : ''}`)
  }

  if (['pettrain', 'entrenarpet'].includes(command)) {
    if (!active) return m.reply('No tienes una mascota activa.')
    updatePetDecay(active)
    const wait = cooldown(user, 'lastPetTrain', 60 * 60 * 1000)
    if (wait) return m.reply(`Tu mascota ya entrenó. Intenta de nuevo en *${timeLeft(wait)}*.`)
    if (active.hunger < 25 || active.happiness < 15) return m.reply('Tu mascota necesita comer y estar feliz antes de entrenar.')
    active.hunger = Math.max(0, active.hunger - 12)
    active.happiness = Math.max(0, active.happiness - 5)
    const levels = addPetExp(active, 30)
    user.lastPetTrain = Date.now()
    return m.reply(`🏋️ ${active.emoji} *${active.name}* ganó *30 XP* entrenando.${levels ? `\n🎉 ¡Subió ${levels} nivel(es)! Ahora es nivel *${active.level}*.` : `\nProgreso: *${active.exp}/${expToNext(active.level)} XP*.`}`)
  }

  if (['petbattle', 'batallapet'].includes(command)) {
    const mentioned = m.mentionedJid?.[0] || m.quoted?.sender
    if (!mentioned) return m.reply('Menciona a la persona contra la que quieres luchar o responde a uno de sus mensajes.\nEjemplo: *.petbattle @usuario*')
    const targetJid = m.pn?.(mentioned) || mentioned
    const opponentUser = global.db.data.users[targetJid]
    if (!opponentUser || !opponentUser.registered) return m.reply('Ese usuario todavía no tiene una cuenta registrada.')
    if (targetJid === m.sender || mentioned === m.sender) return m.reply('No puedes combatir contra ti mismo.')
    initPets(opponentUser)
    const enemyPet = getActivePet(opponentUser)
    if (!active) return m.reply('Necesitas tener una mascota activa para combatir. Usa *.pet*.')
    if (!enemyPet) return m.reply('Tu rival no tiene una mascota activa.')
    const wait = cooldown(user, 'lastPetBattle', 10 * 60 * 1000)
    if (wait) return m.reply(`Tu mascota necesita recuperarse. Podrás combatir otra vez en *${timeLeft(wait)}*.`)
    updatePetDecay(active)
    updatePetDecay(enemyPet)
    if (active.hunger < 15 || active.happiness < 10) return m.reply('Tu mascota está cansada o hambrienta. Aliméntala o juega con ella antes de combatir.')
    if (enemyPet.hunger < 15 || enemyPet.happiness < 10) return m.reply('La mascota rival está demasiado cansada para combatir.')
    const power = pet => {
      const rarity = rarityOf(pet.rarity)
      return (pet.level * 10 + rarity.multiplier * 20 + pet.hunger * 0.12 + pet.happiness * 0.08) * (0.85 + Math.random() * 0.3)
    }
    const myPower = power(active)
    const enemyPower = power(enemyPet)
    const won = myPower >= enemyPower
    const winnerPet = won ? active : enemyPet
    const loserPet = won ? enemyPet : active
    const winnerUser = won ? user : opponentUser
    const loserUser = won ? opponentUser : user
    winnerPet.wins = (Number(winnerPet.wins) || 0) + 1
    loserPet.losses = (Number(loserPet.losses) || 0) + 1
    winnerUser.petWins = (Number(winnerUser.petWins) || 0) + 1
    loserUser.petLosses = (Number(loserUser.petLosses) || 0) + 1
    const winnerLevels = addPetExp(winnerPet, 40)
    addPetExp(loserPet, 15)
    active.hunger = Math.max(0, active.hunger - 12)
    enemyPet.hunger = Math.max(0, enemyPet.hunger - 12)
    active.happiness = Math.max(0, active.happiness - 4)
    enemyPet.happiness = Math.max(0, enemyPet.happiness - 4)
    active.lastCare = enemyPet.lastCare = Date.now()
    user.lastPetBattle = Date.now()
    const myRarity = rarityOf(active.rarity)
    const enemyRarity = rarityOf(enemyPet.rarity)
    const result = won ? '🏆 *¡GANASTE EL COMBATE!*' : '💔 *¡PERDISTE EL COMBATE!*'
    return m.reply([
      '⚔️ *BATALLA DE MASCOTAS*',
      '',
      `${active.emoji} *${active.name}* (Nv. ${active.level} · ${myRarity.name})`,
      '        VS',
      `${enemyPet.emoji} *${enemyPet.name}* (Nv. ${enemyPet.level} · ${enemyRarity.name})`,
      '',
      result,
      `Ganador: ${winnerPet.emoji} *${winnerPet.name}*`,
      `Poder de combate: *${Math.round(myPower)}* vs *${Math.round(enemyPower)}*`,
      '',
      `✨ ${active.name}: +${won ? 40 : 15} XP`,
      `✨ ${enemyPet.name}: +${won ? 15 : 40} XP`,
      won && winnerLevels ? `🎉 ¡${active.name} subió ${winnerLevels} nivel(es)!` : '',
      '',
      'Ambas mascotas perdieron algo de hambre y felicidad. Próximo combate en 10 minutos.'
    ].filter(Boolean).join('\n'))
  }

  if (['petrelease', 'liberarmascota'].includes(command)) {
    const pet = getPetByInput(user, input)
    if (!pet) return m.reply('Indica el número o nombre de la mascota que quieres liberar.')
    if (user.pets.length <= 1) return m.reply('No puedes liberar tu única mascota.')
    user.pets = user.pets.filter(p => p.id !== pet.id)
    if (user.activePet === pet.id) user.activePet = user.pets[0].id
    return m.reply(`🍃 ${pet.emoji} *${pet.name}* fue liberada. Tu mascota activa ahora es otra de tu colección.`)
  }

  if (!active) {
    return m.reply('🐾 Todavía no tienes una mascota activa. Usa *.petshop*, *.petegg* y *.hatch* para comenzar.')
  }

  updatePetDecay(active)
  const rarity = rarityOf(active.rarity)
  return m.reply([
    '🐾 *TU MASCOTA*',
    '',
    `${active.emoji} *${active.name}* — ${rarity.color} *${rarity.name}*`,
    `Nivel: *${active.level}* | XP: *${active.exp}/${expToNext(active.level)}*`,
    `❤️ Salud: *100/100*`,
    `🍖 Hambre: *${active.hunger}/100*`,
    `😊 Felicidad: *${active.happiness}/100*`,
    '',
    `Otras mascotas: *${Math.max(0, user.pets.length - 1)}* | Huevos: *${user.petEggs}*`,
    '',
    'Comandos: *.pets · .petfeed · .petplay · .pettrain*'
  ].join('\n'))
}

handler.command = /^(pet|pets|mascotas|mismascotas|petshop|petegg|comprarhuevo|hatch|abrirhuevo|eclosionar|petactive|activarmascota|petfeed|alimentar|petplay|jugarpet|pettrain|entrenarpet|petbattle|batallapet|petrelease|liberarmascota)$/i
handler.help = ['pet', 'pets', 'petshop', 'petegg', 'hatch', 'petactive', 'petfeed', 'petplay', 'pettrain', 'petbattle @usuario', 'petrelease']
handler.tags = ['eco']
handler.registered = true
handler.exp = 0

export default handler
