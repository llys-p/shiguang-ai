import {applyCookingSteps} from './cookbook-guide'
import { roleStorageKey } from './roles'
const storageKey = () => roleStorageKey('mealPlan')

export const planMeals = [
  { id: 'breakfast', label: '早餐' },
  { id: 'lunch', label: '午餐' },
  { id: 'dinner', label: '晚餐' },
]

// Breakfast recipes may already combine a staple, dairy and egg. Lunch and
// dinner normally need two distinct dishes.
export const mealTarget = (meal) => meal === 'breakfast' ? 1 : 2

function dateKey(date) {
  const year = date.getFullYear()
  if (year < 1 || year > 9999) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return String(year).padStart(4, '0') + '-' + month + '-' + day
}

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null
  }
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(0)
  date.setHours(12, 0, 0, 0)
  date.setFullYear(year, month - 1, day)
  return dateKey(date) === value ? date : null
}

export function todayDate() {
  return dateKey(new Date())
}

export function isPlanDate(value) {
  return parseDate(value) !== null
}

export function shiftPlanDate(value, days) {
  const date = parseDate(value)
  if (!date) return ''
  date.setDate(date.getDate() + days)
  return dateKey(date)
}

export function planWeekDates(value) {
  const start = parseDate(value) || parseDate(todayDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start)
    date.setDate(date.getDate() + index)
    return dateKey(date)
  })
}

function validDetail(detail) {
  return (
    Number.isInteger(detail?.dish?.id) &&
    typeof detail.dish.title === 'string' &&
    !!detail.dish.title.trim() &&
    Number.isFinite(detail.dish.minutes) &&
    typeof detail.dish.intro === 'string' &&
    Number.isInteger(detail.servings) &&
    detail.servings > 0 &&
    Array.isArray(detail.ingredients) &&
    detail.ingredients.every(
      (item) =>
        (Number.isInteger(item?.id) ||
          (typeof item?.id === 'string' && /^c-[a-z0-9-]+$/.test(item.id))) &&
        typeof item.name === 'string' &&
        Number.isFinite(item.grams) &&
        item.grams >= 0,
    ) &&
    Array.isArray(detail.tools) &&
    detail.tools.every(
      (tool) => Number.isInteger(tool?.id) && typeof tool.name === 'string',
    ) &&
    Array.isArray(detail.steps) &&
    detail.steps.every((step) => typeof step === 'string')
  )
}

// Validate stored amounts because a substituted recipe can retain its catalog ID.
export function planNutritionFood(detail, portion = 1) {
  if (detail.dish.id <= 0 || detail.customRecipe || detail.flavorExtras?.length ||
      detail.ingredients.some(item => !Number.isInteger(item.id) || !Number.isInteger(item.grams))) {
    return { name: detail.dish.title, unquantified: true }
  }
  return { recipeId: detail.dish.id, servings: detail.servings, portion,
    ingredients: detail.ingredients.map(({ id, grams }) => ({ id, grams })) }
}

function validMeal(meal) {
  return planMeals.some(({ id }) => id === meal)
}

export function getPlanEntries() {
  try {
    const entries = uni.getStorageSync(storageKey())
    if (entries === '' || entries == null) return []
    if (
      Array.isArray(entries) &&
      entries.every(
        (entry) =>
          typeof entry?.key === 'string' &&
          !!entry.key &&
          isPlanDate(entry.date) &&
          validMeal(entry.meal) &&
          validDetail(entry.detail),
      )
    ) {
      return entries
    }
  } catch {
    throw new Error('无法读取本机饮食计划，请稍后重试。')
  }
  throw new Error('本机的饮食计划数据无法读取。')
}

function persist(entries) {
  try {
    uni.setStorageSync(storageKey(), entries)
  } catch {
    throw new Error('饮食计划未能写入本机，请检查剩余空间后重试。')
  }
}

function recipeIdentity(detail) {
  return JSON.stringify(detail, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return value
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, value[key]]),
    )
  })
}

export function reserveLeftover({key,detail,amount},date,meal) {
  const entries = getPlanEntries()
  if (!isPlanDate(date) || date < todayDate() || !validMeal(meal) || !validDetail(detail)
      || !key || !(amount > 0 && amount <= detail.servings)) throw new Error('请核对留餐信息')
  if (entries.some(row=>row.leftoverKey===key || (row.date===date && row.meal===meal && row.detail.dish.title===detail.dish.title)))
    throw new Error('已经安排过这道菜了')
  const entry = {key:'saved-'+Date.now().toString(36)+'-'+key,date,meal,detail,leftoverKey:key,leftoverPortion:Math.min(1,amount)}
  persist([...entries,entry])
  return entry
}

export function savePlanEntry({ date, meal, detail, blocked = false, serverId = '' }) {
  if (!isPlanDate(date) || !validMeal(meal)) {
    throw new Error('请选择有效的日期和餐次。')
  }
  if (blocked) throw new Error('这道菜含当前忌口食材，无法加入饮食计划。')
  if (!validDetail(detail))
    throw new Error('菜谱信息不完整，无法加入饮食计划。')

  const entries = getPlanEntries()
  const snapshot = recipeIdentity(detail)
  const existing = entries.find(
    (entry) =>
      !entry.leftoverKey && entry.date === date &&
      entry.meal === meal &&
      recipeIdentity(entry.detail) === snapshot,
  )
  if (existing) {
    if (serverId && !existing.serverId) {
      const linked = { ...existing, serverId }
      persist(entries.map(entry => entry.key === existing.key ? linked : entry))
      return { entry: linked, added: false }
    }
    return { entry: existing, added: false }
  }

  const baseKey =
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
  let key = baseKey
  let suffix = 1
  while (entries.some((entry) => entry.key === key)) {
    key = baseKey + '-' + suffix++
  }
  const entry = { key, date, meal, detail: JSON.parse(snapshot), ...(serverId ? { serverId } : {}) }
  persist([...entries, entry])
  return { entry, added: true }
}

export function mirrorGuestPlan({ id, date, meal, detail }) {
  const entries = getPlanEntries()
  const matching = entries.find(entry => entry.serverId === id || (
    !entry.leftoverKey && !entry.serverId && entry.date === date && entry.meal === meal &&
    entry.detail.dish.id === detail.dish.id && recipeIdentity(entry.detail) === recipeIdentity(detail)
  ))
  if (matching) {
    if (!matching.serverId) persist(entries.map(entry => entry.key === matching.key ? { ...entry, serverId: id } : entry))
    return { entry: matching, added: false }
  }
  return savePlanEntry({ date, meal, detail, serverId: id })
}

/** Validate the whole proposed plan first, then persist it with one write. */
export function savePlanBatch(proposals) {
  if (!Array.isArray(proposals) || !proposals.length || proposals.length > 35) {
    throw new Error('一次只能确认 1 至 35 道计划菜。')
  }
  const entries = getPlanEntries()
  const next = [...entries]
  const result = []
  let addedCount = 0
  for (const proposal of proposals) {
    const { date, meal, detail, blocked = false } = proposal || {}
    if (!isPlanDate(date) || !validMeal(meal)) throw new Error('计划包含无效日期或餐次。')
    if (blocked) throw new Error('计划包含当前忌口食材，无法保存。')
    if (!validDetail(detail)) throw new Error('计划菜谱信息不完整，无法保存。')
    const snapshot = recipeIdentity(detail)
    const matching = next.find(entry => entry.date === date && entry.meal === meal && recipeIdentity(entry.detail) === snapshot)
    if (matching) { result.push({ entry: matching, added: false }); continue }
    if (next.some(entry => !entry.serverId && entry.date === date && entry.meal === meal &&
    entry.detail.dish.id === detail.dish.id && recipeIdentity(entry.detail) === recipeIdentity(detail))) {
      throw new Error(`${date} ${planMeals.find(item => item.id === meal).label}已有这道菜，请重新生成预览。`)
    }
    if (next.filter(entry => entry.date === date && entry.meal === meal).length >= mealTarget(meal)) {
      throw new Error(`${date} ${planMeals.find(item => item.id === meal).label}已经达到建议菜数，请重新生成预览。`)
    }
    const entry = { key: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10), date, meal, detail: JSON.parse(snapshot) }
    next.push(entry)
    result.push({ entry, added: true })
    addedCount++
  }
  if (addedCount) persist(next)
  return { entries: result, addedCount }
}

export function removePlanSlot(date, meal) {
  if (!isPlanDate(date) || !validMeal(meal)) throw new Error('请选择有效的日期和餐次。')
  const entries = getPlanEntries()
  const removed = entries.filter(entry => entry.date === date && entry.meal === meal)
  if (!removed.length) throw new Error('该餐没有可移除的安排，请重新生成预览。')
  persist(entries.filter(entry => entry.date !== date || entry.meal !== meal))
  return { removed, changed: true }
}

export function replacePlanSlot({ date, meal, detail, blocked = false }) {
  if (!isPlanDate(date) || !validMeal(meal)) throw new Error('请选择有效的日期和餐次。')
  if (blocked) throw new Error('这道菜含当前忌口食材，无法保存。')
  if (!validDetail(detail)) throw new Error('替换菜谱信息不完整，无法保存。')
  const entries = getPlanEntries()
  const removed = entries.filter(entry => entry.date === date && entry.meal === meal)
  if (!removed.length) throw new Error('该餐没有可替换的安排，请重新生成预览。')
  const snapshot = recipeIdentity(detail)
  if (removed.length === 1 && recipeIdentity(removed[0].detail) === snapshot) {
    return { removed: [], entry: removed[0], changed: false }
  }
  const entry = { key: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10), date, meal, detail: JSON.parse(snapshot) }
  persist([...entries.filter(item => item.date !== date || item.meal !== meal), entry])
  return { removed, entry, changed: true }
}

export function getPlannedDetail(key) {
  if (typeof key !== 'string' || !key) return null
  return applyCookingSteps(getPlanEntries().find((entry) => entry.key === key)?.detail ?? null)
}

export function removePlanEntry(key) {
  const entries = getPlanEntries()
  const next = entries.filter((entry) => entry.key !== key)
  if (next.length !== entries.length) persist(next)
  return next
}

export function totalPlanIngredients(entries) {
  const totals = new Map()
  for (const entry of entries) {
    if (entry.leftoverKey) continue
    for (const item of entry.detail.ingredients) {
      const total = totals.get(item.id) || {
        id: item.id,
        name: item.name,
        grams: 0,
      }
      total.grams += item.grams
      totals.set(item.id, total)
    }
  }
  return [...totals.values()]
}
