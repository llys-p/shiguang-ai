import {atlasRow} from './atlas-recipes'
import { api, getProfile } from './kitchen'
import { getPlanEntries, isPlanDate, mirrorGuestPlan, planMeals, savePlanEntry, todayDate } from './meal-plan'
import { roleStorageKey } from './roles'

const tokenKey = () => roleStorageKey('planGuestToken')
const header = token => ({ Authorization: `Bearer ${token}` })
const pendingSessions = new Map()
const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)
function assertActive(key) {
  if (key !== tokenKey()) throw new Error('角色已切换，请重新打开当前角色的页面。')
}

async function token(create = false) {
  const key = tokenKey()
  const value = uni.getStorageSync(key)
  if (validToken(value)) return value
  if (pendingSessions.has(key)) return pendingSessions.get(key)
  if (!create) return ''
  const issued = api('/plan-sessions', {}).then(session => {
    assertActive(key)
    if (!validToken(session?.token)) throw new Error('计划服务未返回有效的角色凭证。')
    uni.setStorageSync(key, session.token)
    return session.token
  }).finally(() => pendingSessions.delete(key))
  pendingSessions.set(key, issued)
  return issued
}

export async function guestCredential(create = false) {
  return token(create)
}

// A browser may retain its role token after the local database is replaced.
// Renew only on an explicit 401, then retry the original request once.
export async function withGuestCredential(create, request) {
  const roleKey = tokenKey()
  const current = await token(create)
  const run = async (credential, renewed) => {
    assertActive(roleKey)
    const result = await request(credential)
    assertActive(roleKey)
    return { result, credential, renewed }
  }
  try {
    return await run(current, false)
  } catch (error) {
    if (error.statusCode !== 401 || !current || tokenKey() !== roleKey) throw error
    // Another request may already have replaced this role's expired token.
    // Never remove that newer token when an older 401 arrives late.
    const latest = uni.getStorageSync(roleKey)
    if (validToken(latest) && latest !== current) return run(latest, true)
    if (latest === current) uni.removeStorageSync(roleKey)
    const credential = await token(true)
    return run(credential, true)
  }
}

export async function addBuiltinPlan({ recipeId, date, meal, servings }) {
  const activeTokenKey = tokenKey()
  if (!Number.isInteger(recipeId) || recipeId < 1 || !isPlanDate(date) || date < todayDate() ||
      !planMeals.some(item => item.id === meal) || !Number.isInteger(servings) || servings < 1 || servings > 12)
    throw new Error('请选择有效的菜谱、日期、餐次和人数。')
  if (getPlanEntries().some(entry => entry.date === date && entry.meal === meal && entry.detail.dish.id === recipeId))
    throw new Error('这道菜已经安排在所选餐次。')
  const detail = await api(`/recipes/${recipeId}?servings=${servings}`)
  if (tokenKey() !== activeTokenKey) throw new Error('角色已切换，请重新选择菜谱。')
  if (detail.ingredients.some(item => getProfile().avoid.includes(item.id)))
    throw new Error('这道菜含当前忌口食材，无法加入计划。')
  if (atlasRow(recipeId)) return savePlanEntry({date,meal,detail})
  const { result: saved } = await withGuestCredential(true, credential =>
    tokenKey() === activeTokenKey
      ? api('/plans/entries', { recipeId, date, meal, servings }, { headers: header(credential) })
      : Promise.reject(new Error('角色已切换，请重新选择菜谱。')))
  if (tokenKey() !== activeTokenKey) throw new Error('角色已切换；原角色的计划会在下次打开时同步。')
  mirrorGuestPlan({ ...saved, detail })
  return saved
}

export async function addBuiltinMeal({ recipes, date, meal, servings }) {
  const activeTokenKey = tokenKey()
  const ids = Array.isArray(recipes) ? recipes.map(recipe => recipe?.id) : []
  if (ids.length < 2 || ids.length > 6 || ids.some(id => !Number.isInteger(id) || id < 1) ||
      new Set(ids).size !== ids.length || !isPlanDate(date) || date < todayDate() ||
      !planMeals.some(item => item.id === meal) || !Number.isInteger(servings) || servings < 1 || servings > 12)
    throw new Error('请选择有效的整餐菜谱、日期、餐次和人数。')
  if (getPlanEntries().some(entry => entry.date === date && entry.meal === meal && ids.includes(entry.detail.dish.id)))
    throw new Error('整餐中有菜谱已安排在该餐次。')
  const details = await Promise.all(ids.map(id => api(`/recipes/${id}?servings=${servings}`)))
  if (tokenKey() !== activeTokenKey) throw new Error('角色已切换，请重新选择菜谱。')
  if (details.some(detail => detail.ingredients.some(item => getProfile().avoid.includes(item.id))))
    throw new Error('整餐中有菜谱含当前忌口食材，无法加入计划。')
  const { result: saved } = await withGuestCredential(true, credential => api('/plans/entries/batch',
    ids.map(recipeId => ({ recipeId, date, meal, servings })), { headers: header(credential) }))
  if (tokenKey() !== activeTokenKey) throw new Error('角色已切换；原角色的计划会在下次打开时同步。')
  saved.forEach((entry, index) => mirrorGuestPlan({ ...entry, detail: details[index] }))
  return saved
}

export async function syncGuestPlans() {
  const activeTokenKey = tokenKey()
  const credential = await token(false)
  if (!credential || tokenKey() !== activeTokenKey) return 0
  // A replaced local database invalidates the saved guest token. Reissue it
  // on 401 so the device-local plan remains usable without a stale-token error.
  let added = 0
  const known = new Set(getPlanEntries().map(entry => entry.serverId).filter(Boolean))
  const details = new Map()
  const pageSize = 100
  for (let page = 1; page <= 1000; page++) {
    if (tokenKey() !== activeTokenKey) return added
    const { result: rows } = await withGuestCredential(true, current =>
      api(`/plans/entries?page=${page}&size=${pageSize}`, undefined, { headers: header(current) }))
    if (tokenKey() !== activeTokenKey) return added
    for (const row of rows) {
      if (known.has(row.id)) continue
      const key = `/recipes/${row.recipeId}?servings=${row.servings}`
      if (!details.has(key)) details.set(key, await api(key))
      if (tokenKey() !== activeTokenKey) return added
      if (mirrorGuestPlan({ ...row, detail: details.get(key) }).added) added++
      known.add(row.id)
    }
    if (rows.length < pageSize) return added
  }
  throw new Error('计划记录过多，尚未同步全部历史；请稍后重试。')
}

export async function removeGuestPlan(serverId) {
  if (!serverId) return
  const credential = await token(false)
  if (!credential) throw new Error('找不到当前角色的计划凭证。')
  try {
    await withGuestCredential(true, current => api(`/plans/entries/${encodeURIComponent(serverId)}`, {},
      { method: 'DELETE', headers: header(current) }))
  } catch (error) {
    if (error.statusCode !== 404) throw error
  }
}

export async function persistLocalBuiltinPlan(entry) {
  const recipeId = entry?.detail?.dish?.id
  if (entry?.leftoverKey || entry?.serverId || entry?.detail?.customRecipe || entry?.detail?.flavorExtras?.length || !Number.isInteger(recipeId) || recipeId < 1 ||
      !isPlanDate(entry.date) || entry.date < todayDate()) return null
  const { result: saved } = await withGuestCredential(true, credential => api('/plans/entries', {
    recipeId, date: entry.date, meal: entry.meal, servings: entry.detail.servings,
  }, { headers: header(credential) }))
  mirrorGuestPlan({ ...saved, detail: entry.detail })
  return saved
}
