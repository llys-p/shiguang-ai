import { customUnit } from './pantry-units'
import { isPlanDate, todayDate, shiftPlanDate } from './meal-plan'
// 冰箱库存属于「家庭共享」数据：同一个设备上的所有角色共用同一份库存，
// 因此不按角色加前缀；角色私有的身体数据、计划与记录另行隔离（见 roles.js）。
export const householdScope = 'shared'
const storageKey = 'sg.household'

const aliases = new Map([
  ['西红柿', '番茄'], ['洋柿子', '番茄'], ['马铃薯', '土豆'],
  ['包菜', '卷心菜'], ['圆白菜', '卷心菜'], ['甘蓝', '卷心菜'],
  ['西兰苔', '西兰花'], ['青花菜', '西兰花'], ['地瓜', '红薯'],
  ['番薯', '红薯'], ['绿豆芽菜', '绿豆芽'], ['花菜', '菜花'],
])

export function ingredientNameKey(name) {
  return name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase()
}

export function findCatalogIngredient(name, ingredients) {
  const key = ingredientNameKey(name)
  return ingredients.find(item => ingredientNameKey(item.name) === key) ||
    ingredients.find(item => ingredientNameKey(item.name) === aliases.get(key))
}

function validStock(stock) {
  return stock && typeof stock === 'object' && !Array.isArray(stock) &&
    Object.entries(stock).every(([id, grams]) => /^[1-9]\d*$/.test(id) && validGrams(grams))
}

const validGrams = grams => Number.isInteger(grams) && grams >= 0 && grams <= 50000
const validName = name => typeof name === 'string' && name.length <= 40 &&
  /^[\p{L}\p{N}][\p{L}\p{N} ·・.'’()（）\-]*$/u.test(name) && /\p{L}/u.test(name)

export function pantryGrams(value) {
  const text = String(value).trim()
  if (!/^\d+$/.test(text)) throw new Error('库存请输入非负整数克数。')
  const grams = Number(text)
  if (!validGrams(grams)) throw new Error('每种食材最多记录 50000 克。')
  return grams
}

export function pantryName(value) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : ''
  if (!validName(name)) throw new Error('请输入 1 至 40 个字符的食材名称。')
  return name
}

export const isCustomIngredientId = id => typeof id === 'string' && /^c-[a-z0-9]+-[a-z0-9]+$/.test(id)

export function newCustomIngredientId() {
  return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2) || '0'}`
}

function validCustom(custom, allowLegacy = false) {
  if (!Array.isArray(custom) || !custom.every(item => item && validName(item.name) && validGrams(item.grams) &&
      (isCustomIngredientId(item.id) || (allowLegacy && item.id === undefined)))) return false
  const ids = custom.filter(item => item.id !== undefined).map(item => item.id)
  return new Set(ids).size === ids.length &&
    new Set(custom.map(item => ingredientNameKey(item.name))).size === custom.length
}

function validCustomLinks(links) {
  return links && typeof links === 'object' && !Array.isArray(links) &&
    Object.entries(links).every(([key, item]) => isCustomIngredientId(key) &&
      item && Number.isInteger(item.id) && item.id > 0 && validName(item.name))
}

export function readHousehold(migrateLegacy = true) {
  let saved
  try {
    saved = uni.getStorageSync(storageKey)
  } catch {
    throw new Error('无法读取冰箱库存，请重试。')
  }
  if (saved === '' || saved == null) return { stock: {}, cooked: [], custom: [], customLinks: {} }
  if (!saved || !validStock(saved.stock) ||
      !Array.isArray(saved.cooked) || !saved.cooked.every(key => typeof key === 'string') ||
      (saved.custom !== undefined && !validCustom(saved.custom, true)) ||
      (saved.customLinks !== undefined && !validCustomLinks(saved.customLinks))) {
    throw new Error('冰箱库存数据无法读取。')
  }
  const custom = saved.custom || []
  const next = {
    stock: { ...saved.stock },
    cooked: [...saved.cooked],
    deductions: { ...saved.deductions },
    storage: { ...saved.storage },
    custom: custom.map(item => ({ ...item, id: item.id || (migrateLegacy ? newCustomIngredientId() : null) })),
    customLinks: { ...saved.customLinks },
  }
  if (migrateLegacy && custom.some(item => item.id === undefined)) saveHousehold(next)
  return next
}

export function storageStatus(meta, today = todayDate()) {
  if (!meta?.expires) return ''
  if (meta.expires < today) return '已过标注日期'
  if (meta.expires === today) return '今天到期'
  return meta.expires <= shiftPlanDate(today, 3) ? '临近到期' : ''
}

export function stockSignals(household, today = todayDate()) {
  const stock = { ...household.stock }, priority = []
  for (const [id, meta] of Object.entries(household.storage || {})) {
    if (!(stock[id] > 0) || !meta.expires) continue
    if (meta.expires < today) delete stock[id]
    else if (storageStatus(meta, today)) priority.push(Number(id))
  }
  return { stock, priority }
}

// Read-only snapshot for recipes. Never use it to overwrite the raw inventory.
export function cookingInventory(household = readHousehold(), today = todayDate()) {
  const {stock,priority} = stockSignals(household,today)
  const custom = household.custom.filter(item => {
    const expires = household.storage?.[item.id]?.expires
    return !expires || expires >= today
  })
  return {...household,stock,priority:priority.slice(0,100),custom}
}

export function saveStorage(item, zone, bought, expires) {
  if (!['', '冷藏', '冷冻', '常温'].includes(zone) ||
      bought && (!isPlanDate(bought) || bought > todayDate()) ||
      expires && (!isPlanDate(expires) || bought && expires < bought))
    throw new Error('请核对购买日期和到期日期。')
  const next = readHousehold()
  if (!stockForIngredient(next, item.id)) throw new Error('请先添加库存。')
  next.storage = { ...next.storage, [item.id]: { name: item.name, zone, bought, expires } }
  return saveHousehold(next)
}

function saveHousehold(next) {
  for (const id of Object.keys(next.storage || {})) {
    const key = isCustomIngredientId(id) ? id : Number(id)
    if (!stockForIngredient(next, key)) delete next.storage[id]
  }
  try {
    uni.setStorageSync(storageKey, next)
  } catch {
    throw new Error('库存未能保存，请检查设备空间。')
  }
  return next
}

export function replaceStock(stock, custom, customLinks) {
  if (!validStock(stock)) {
    throw new Error('库存请输入 0 至 50000 克的整数。')
  }
  const next = readHousehold()
  next.stock = { ...stock }
  if (custom !== undefined) {
    if (!validCustom(custom)) throw new Error('自定义食材名称重复或库存无效。')
    next.custom = custom.map(item => ({ ...item }))
  }
  if (customLinks !== undefined) {
    if (!validCustomLinks(customLinks)) throw new Error('食材目录关联无效。')
    next.customLinks = { ...customLinks }
    for (const [old, link] of Object.entries(customLinks)) {
      const meta = next.storage?.[old], existing = next.storage?.[link.id]
      if (meta && (!existing || (meta.expires && (!existing.expires || existing.expires > meta.expires)))) {
        next.storage[link.id] = {...meta,name:link.name}
      }
      if (meta) delete next.storage[old]
    }
  }
  return saveHousehold(next)
}

export function pantryForCatalog(household, ingredients) {
  const stock = { ...household.stock }
  const custom = []
  const customLinks = { ...household.customLinks }
  for (const item of household.custom) {
    const match = findCatalogIngredient(item.name, ingredients)
    if (!match) {
      custom.push(item)
      continue
    }
    stock[match.id] = pantryGrams((stock[match.id] || 0) + item.grams)
    customLinks[item.id] = { id: match.id, name: match.name }
  }
  return { ...household, stock, custom, customLinks }
}

function resolveIngredient(item, household) {
  if (!isCustomIngredientId(item.id)) return item
  const linked = household.customLinks?.[item.id]
  if (linked) return { ...item, ...linked }
  const custom = household.custom.find(candidate => candidate.id === item.id) ||
    household.custom.find(candidate => ingredientNameKey(candidate.name) === ingredientNameKey(item.name))
  return custom ? { ...item, id: custom.id, name: custom.name } : item
}

export function stockForIngredient(household, id) {
  const catalogId = household.customLinks?.[id]?.id
  if (catalogId) return household.stock[catalogId] || 0
  return isCustomIngredientId(id)
    ? household.custom.find(item => item.id === id)?.grams || 0
    : household.stock[id] || 0
}

export function usableStock(household,id) {
  const resolved = household.customLinks?.[id]?.id || id
  const expires = household.storage?.[resolved]?.expires
  return expires && expires < todayDate() ? 0 : stockForIngredient(household,id)
}

export function shoppingNeeds(entries, household) {
  const needs = new Map()
  for (const entry of entries) {
    if (entry.leftoverKey || household.cooked.includes(entry.key)) continue
    for (const ingredient of entry.detail.ingredients) {
      const item = resolveIngredient(ingredient, household)
      const current = needs.get(item.id) || { id: item.id, name: item.name, grams: 0 }
      current.grams += item.grams
      needs.set(item.id, current)
    }
  }
  return [...needs.values()].map(item => {
    const stock = usableStock(household, item.id)
    return { ...item, stock, buy: Math.max(0, item.grams - stock) }
  })
}

export function addShoppingItem(item) {
  if ((!isCustomIngredientId(item.id) && (!Number.isInteger(item.id) || item.id < 1)) || !validGrams(item.grams))
    throw new Error('采购数量无效。')
  const next = readHousehold()
  const resolved = resolveIngredient(item, next)
  if (usableStock(next,resolved.id) !== stockForIngredient(next,resolved.id)) throw new Error("请先在库存中处理已过期的" + resolved.name)
  if (resolved.grams <= stockForIngredient(next, resolved.id)) return next
  if (isCustomIngredientId(resolved.id)) {
    const custom = next.custom.find(candidate => candidate.id === resolved.id)
    if (custom) custom.grams = resolved.grams
    else next.custom.push({ id: resolved.id, name: pantryName(resolved.name), grams: resolved.grams })
  } else {
    next.stock[resolved.id] = resolved.grams
  }
  return saveHousehold(next)
}

/**
 * 把识别到的食材按克数累加进冰箱：目录里能对上的记到目录食材，
 * 目录里没有的按自定义食材保存，识别出来的名字不会丢。
 * 同一批里重名的食材只会在自定义列表里出现一次。
 */
export function addPantryGrams(items, ingredients) {
  if (!Array.isArray(items) || !items.length) throw new Error('没有可放进冰箱的食材。')
  // Check the entire draft before changing stock; one mistyped row must not be lost.
  const rows = items.map((item, index) => {
    let name
    try { name = pantryName(item?.name) }
    catch { throw new Error(`第 ${index + 1} 项食材名称无效，请修改后重试。`) }
    const grams = Number(item?.grams)
    if (!Number.isInteger(grams) || grams < 1 || grams > 5000)
      throw new Error(`第 ${index + 1} 项克数请填写 1 至 5000 的整数。`)
    return { name, grams, unit: customUnit(item.unit).unit }
  })
  const next = readHousehold()
  const capped = grams => pantryGrams(Math.min(50000, grams))
  const matched = []
  const created = []
  for (const row of rows) {
    const { name, grams } = row
    const catalog = findCatalogIngredient(name, ingredients)
    if (catalog) {
      next.stock[catalog.id] = capped((next.stock[catalog.id] || 0) + grams)
      if (!matched.includes(catalog.name)) matched.push(catalog.name)
      continue
    }
    const key = ingredientNameKey(name)
    const existing = next.custom.find(item => ingredientNameKey(item.name) === key)
    if (existing) existing.grams = capped(existing.grams + grams)
    else next.custom.push({ id: newCustomIngredientId(), name, unit: row.unit, grams: capped(grams) })
    if (!created.includes(name)) created.push(name)
  }
  if (!matched.length && !created.length) throw new Error('没有可放进冰箱的食材。')
  saveHousehold(next)
  return { matched, created, household: next }
}

function adjustStock(next, item, delta) {
  const resolved = resolveIngredient(item, next)
  const grams = pantryGrams(stockForIngredient(next, resolved.id) + delta)
  if (isCustomIngredientId(resolved.id)) {
    const custom = next.custom.find(row => row.id === resolved.id)
    if (custom) custom.grams = grams
    else next.custom.push({ id: resolved.id, name: pantryName(resolved.name), grams })
  } else next.stock[resolved.id] = grams
}

export function markCooked(entry, allowShortage = false) {
  const next = readHousehold()
  if (entry.leftoverKey || String(entry.key).startsWith("saved-")) throw new Error("留餐无需再次扣库存")
  if (next.cooked.includes(entry.key)) return next
  const needs = shoppingNeeds([entry], next)
  const short = needs.filter(row => row.buy)
  if (short.length && !allowShortage) {
    const error = new Error('库存不足：' + short.map(row => row.name + '缺' + row.buy + '克').join('、'))
    error.shortage = true
    throw error
  }
  const used = []
  for (const { id, name, grams, stock } of needs) {
    const amount = Math.min(stock, grams)
    if (!amount) continue
    adjustStock(next, { id, name }, -amount)
    used.push({ id, name, grams: amount, storage: next.storage?.[id] })
  }
  next.deductions = { ...next.deductions, [entry.key]: used }
  next.cooked.push(entry.key)
  return saveHousehold(next)
}

export function undoCooked(key) {
  const next = readHousehold()
  if (!next.cooked.includes(key)) return next
  const used = next.deductions?.[key]
  if (!Array.isArray(used)) throw new Error('旧记录没有扣减明细，请手动核对库存。')
  for (const item of used) {
    const id = next.customLinks?.[item.id]?.id || item.id
    const current = next.storage[id]
    if (item.storage && (!current || (item.storage.expires && (!current.expires || item.storage.expires < current.expires))))
      next.storage[id] = item.storage
    adjustStock(next, item, item.grams)
  }
  delete next.deductions[key]
  next.cooked = next.cooked.filter(value => value !== key)
  return saveHousehold(next)
}

export function purchaseBatch(rows) {
  if (!rows.length) throw new Error('请先选购食材')
  const next = readHousehold()
  for (const item of rows) {
    const grams = pantryGrams(item.amount)
    if (!grams) throw new Error('实际购买量应大于零')
    if (usableStock(next,item.id) !== stockForIngredient(next,item.id)) throw new Error("请先在库存中处理已过期的" + item.name)
    if (stockForIngredient(next, item.id) !== item.stock) throw new Error('库存已变动，请重新核对')
    adjustStock(next, item, grams)
  }
  return saveHousehold(next)
}
