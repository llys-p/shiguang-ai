import { api, selection, getProfile } from './kitchen'
import { readHousehold, stockSignals } from './household'

// Only public per-person amounts live in the index. Never cache household or role data.
export function readCookingStock() {
  const household = readHousehold()
  const excluded = new Set([...selection().avoid, ...getProfile().allergies])
  const {stock: usable, priority} = stockSignals(household)
  const stock = new Map()
  for (const key of Object.keys(household.stock)) {
    const id = Number(key)
    const grams = usable[id]
    if (grams > 0 && !excluded.has(id)) stock.set(id, grams)
  }
  return {stock, excluded, priority}
}

export async function loadCookingIndex() {
  const rows = await api('/plaza/cooking-index')
  return rows.map(({ card, amounts }) => {
    const needs = new Map()
    for (const { id, gramsPerPerson } of amounts) {
      if (!Number.isInteger(gramsPerPerson) || gramsPerPerson <= 0) return { card, needs: [] }
      needs.set(id, (needs.get(id) || 0) + gramsPerPerson)
    }
    return { card, needs: [...needs] }
  })
}

export function cookableRecipes(index, { stock, excluded, priority }, servings, mode, favorites, eaten) {
  const results = [], order = new Map()
  for (const {card, needs} of index) {
    if (!needs.length || needs.some(([id]) => excluded.has(id))) continue
    const missing = needs.filter(([id, grams]) => (stock.get(id) || 0) < servings * grams)
    const urgent = needs.some(([id]) => priority.includes(id))
    if (mode === '只差一种' ? missing.length !== 1 : missing.length) continue
    if (mode === '优先消耗' && !urgent) continue
    if (mode === '健身' && !card.ingredients.some(name=>/鸡蛋|鸡胸|肉|鱼|虾|豆腐|豆干/.test(name))) continue
    if (mode === '下饭' && (!/炒|烧|煎/.test(card.kindLabel+card.title) || !card.flavors.some(f=>['SOUR','SPICY','SALTY','SAVORY'].includes(f)))) continue
    if (mode === '省钱') order.set(card.id,(urgent ? 0 : 1000) + needs.length)
    if (mode === '十分钟内' && card.minutes > 10) continue
    if (mode === '收藏未吃' && (!favorites.has(card.id) || eaten.has(card.id))) continue
    if (mode === '换换口味' && eaten.has(card.id)) continue
    results.push(missing.length ? { ...card, gap: missing[0][1] * servings - (stock.get(missing[0][0]) || 0), missingId: missing[0][0] } : card)
  }
  if (mode === "省钱") results.sort((a,b)=>order.get(a.id)-order.get(b.id))
  return results
}
