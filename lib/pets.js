export const PET_EGG_PRICE = { coins: 1200, diamonds: 2 }

export const PET_RARITIES = [
  { id: 'comun', name: 'Común', chance: 55, color: '⚪', multiplier: 1 },
  { id: 'poco_comun', name: 'Poco común', chance: 25, color: '🟢', multiplier: 1.15 },
  { id: 'raro', name: 'Raro', chance: 13, color: '🔵', multiplier: 1.35 },
  { id: 'epico', name: 'Épico', chance: 5, color: '🟣', multiplier: 1.65 },
  { id: 'legendario', name: 'Legendario', chance: 1.8, color: '🟠', multiplier: 2 },
  { id: 'mitico', name: 'Mítico', chance: 0.2, color: '🔴', multiplier: 2.5 }
]

export const PET_SPECIES = [
  { name: 'Perro', emoji: '🐶', rarity: 'comun' },
  { name: 'Gato', emoji: '🐱', rarity: 'comun' },
  { name: 'Conejo', emoji: '🐰', rarity: 'comun' },
  { name: 'Zorro', emoji: '🦊', rarity: 'poco_comun' },
  { name: 'Pingüino', emoji: '🐧', rarity: 'poco_comun' },
  { name: 'Mapache', emoji: '🦝', rarity: 'poco_comun' },
  { name: 'Lobo', emoji: '🐺', rarity: 'raro' },
  { name: 'Tigre', emoji: '🐯', rarity: 'raro' },
  { name: 'Panda', emoji: '🐼', rarity: 'raro' },
  { name: 'Unicornio', emoji: '🦄', rarity: 'epico' },
  { name: 'Fénix', emoji: '🔥', rarity: 'epico' },
  { name: 'Grifo', emoji: '🦅', rarity: 'legendario' },
  { name: 'Dragón', emoji: '🐉', rarity: 'legendario' },
  { name: 'Dragón celestial', emoji: '🐲', rarity: 'mitico' }
]

export function initPets(user) {
  user.pets ||= []
  user.petEggs = Math.max(0, Number(user.petEggs) || 0)
  user.activePet = user.activePet || null
  for (const pet of user.pets) {
    pet.hunger = clamp(pet.hunger, 0, 100, 100)
    pet.happiness = clamp(pet.happiness, 0, 100, 100)
    pet.level = Math.max(1, Number(pet.level) || 1)
    pet.exp = Math.max(0, Number(pet.exp) || 0)
    pet.lastCare = Number(pet.lastCare) || Date.now()
  }
  if (user.activePet && !user.pets.some(p => p.id === user.activePet)) {
    user.activePet = user.pets[0]?.id || null
  }
  return user
}

const clamp = (value, min, max, fallback) => {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export function getActivePet(user) {
  initPets(user)
  return user.pets.find(p => p.id === user.activePet) || null
}

export function updatePetDecay(pet, now = Date.now()) {
  const elapsed = Math.max(0, now - (Number(pet.lastCare) || now))
  const periods = Math.floor(elapsed / (6 * 60 * 60 * 1000))
  if (periods > 0) {
    pet.hunger = Math.max(0, pet.hunger - periods * 8)
    pet.happiness = Math.max(0, pet.happiness - periods * 5)
    pet.lastCare = (Number(pet.lastCare) || now) + periods * 6 * 60 * 60 * 1000
  }
  return pet
}

export function rollPet() {
  const roll = Math.random() * 100
  let total = 0
  let rarity = PET_RARITIES[0]
  for (const item of PET_RARITIES) {
    total += item.chance
    if (roll < total) {
      rarity = item
      break
    }
  }
  const choices = PET_SPECIES.filter(p => p.rarity === rarity.id)
  const species = choices[Math.floor(Math.random() * choices.length)]
  return {
    id: `pet_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    name: species.name,
    emoji: species.emoji,
    rarity: rarity.id,
    level: 1,
    exp: 0,
    hunger: 100,
    happiness: 100,
    createdAt: Date.now(),
    lastCare: Date.now()
  }
}

export function rarityOf(id) {
  return PET_RARITIES.find(r => r.id === id) || PET_RARITIES[0]
}

export function expToNext(level) {
  return 50 + Math.max(0, level - 1) * 35
}

export function addPetExp(pet, amount) {
  pet.exp = (Number(pet.exp) || 0) + amount
  let levels = 0
  while (pet.exp >= expToNext(pet.level)) {
    pet.exp -= expToNext(pet.level)
    pet.level++
    levels++
  }
  return levels
}
