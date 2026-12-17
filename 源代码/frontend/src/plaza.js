import { api, getProfile, library, setFavorite } from './kitchen'
import { roleStorageKey } from './roles'
import { guestCredential, withGuestCredential } from './guest-plan'
import { readRecipeFeedback } from './progress'
import { readHousehold } from './household'
import { effectiveGoal } from './goal-periods'
import { todayDate } from './meal-plan'

const recentKey = () => roleStorageKey('plazaRecent')
const favoriteKey = () => roleStorageKey('plazaFavorites')
const unifiedKey = () => roleStorageKey('plazaFavoritesUnified')

function header(token) {
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export function recentViews() {
  try {
    const saved = uni.getStorageSync(recentKey())
    if (!Array.isArray(saved)) return []
    return saved.filter((id) => Number.isInteger(id) && id > 0).slice(0, 20)
  } catch {
    return []
  }
}

/** 浏览历史只留在本机，用来给「猜你喜欢」提供短期信号，不上传服务器。 */
export function rememberView(id) {
  if (!Number.isInteger(id) || id < 1) return
  const next = [id, ...recentViews().filter((item) => item !== id)].slice(0, 20)
  try { uni.setStorageSync(recentKey(), next) } catch { /* 历史记录写不进去不影响浏览 */ }
}

export function cachedFavorites() {
  try {
    const saved = uni.getStorageSync(favoriteKey())
    const local = library().favorites.map(item => item.dish?.id)
      .filter(id => Number.isInteger(id) && id > 0)
    return [...new Set([...(Array.isArray(saved) ? saved : []), ...local])]
      .filter(id => Number.isInteger(id) && id > 0)
  } catch {
    return []
  }
}

function cacheFavorites(ids) {
  try { uni.setStorageSync(favoriteKey(), ids) } catch { /* 服务器仍是收藏的准数据源 */ }
}

export async function loadHome() {
  await loadFavorites().catch(() => cachedFavorites())
  const recent = recentViews().join(',')
  const liked = feedbackIds('like')
  const disliked = feedbackIds('dislike')
  const query = []
  if (recent) query.push('recent=' + recent)
  if (liked) query.push('liked=' + liked)
  if (disliked) query.push('disliked=' + disliked)
  const profile = getProfile(), stock = readHousehold().stock || {}
  const csv = values => (Array.isArray(values) ? values : []).filter(value => Number.isInteger(value) && value > 0).slice(0, 30).join(',')
  const stockIds = Object.keys(stock).map(Number).filter(id => Number.isInteger(id) && stock[id] > 0).slice(0, 30).join(',')
  if (stockIds) query.push('stock=' + stockIds)
  for (const [key, values] of [['avoid', profile.avoid], ['tools', profile.tools], ['ingredientLikes', profile.likes], ['ingredientDislikes', profile.dislikes]]) {
    const value = csv(values); if (value) query.push(key + '=' + value)
  }
  const goal = effectiveGoal(todayDate()); if (goal) query.push('goal=' + encodeURIComponent(goal))
  const { result } = await withGuestCredential(false, token =>
    api(`/plaza/home${query.length ? `?${query.join('&')}` : ''}`,
      undefined, { headers: header(token) }))
  return result
}

/** 口味标记只在本机，按菜谱编号交给「猜你喜欢」，不喜欢过的菜和相似菜会更少出现。 */
function feedbackIds(rating) {
  try {
    return readRecipeFeedback().filter((row) => row.rating === rating)
      .map((row) => row.dishId).slice(0, 20).join(',')
  } catch {
    return ''
  }
}

export async function loadFilters() {
  return api('/plaza/filters')
}

export async function searchRecipes({ q = '', kind = '', flavor = '', maxMinutes = 0, tool = 0, topic = '', page = 1, size = 12 } = {}) {
  const query = []
  if (q.trim()) query.push('q=' + encodeURIComponent(q.trim().slice(0, 40)))
  if (kind) query.push('kind=' + encodeURIComponent(kind))
  if (flavor) query.push('flavor=' + encodeURIComponent(flavor))
  if (maxMinutes) query.push('maxMinutes=' + maxMinutes)
  if (tool) query.push('tool=' + tool)
  if (topic) query.push('topic=' + encodeURIComponent(topic))
  query.push('page=' + page, 'size=' + size)
  return api('/plaza/recipes?' + query.join('&'))
}

export async function loadFavorites() {
  const local = library().favorites.filter(item => Number.isInteger(item.dish?.id) && item.dish.id > 0)
  const localIds = cachedFavorites()
  const existingToken = await guestCredential(false)
  if (!existingToken && !localIds.length) return localIds
  const { result, credential: token, renewed } = await withGuestCredential(Boolean(localIds.length), current =>
    api('/plaza/favorites', undefined, { headers: header(current) }))
  const server = new Set(Array.isArray(result?.ids) ? result.ids.filter((id) => Number.isInteger(id) && id > 0) : [])
  const migrated = Boolean(uni.getStorageSync(unifiedKey())) && Boolean(existingToken) && !renewed
  if (!migrated) {
    for (const id of localIds) if (!server.has(id)) {
      await api(`/plaza/favorites/${id}`, {}, { method: 'PUT', headers: header(token) })
      server.add(id)
    }
  }
  for (const item of local) if (!server.has(item.dish.id)) setFavorite(item, false)
  const known = new Set(local.map(item => item.dish.id))
  for (const id of server) if (!known.has(id)) {
    const detail = await api(`/recipes/${id}?servings=${getProfile().servings}`)
    setFavorite(detail, true)
  }
  const ids = [...server]
  cacheFavorites(ids)
  uni.setStorageSync(unifiedKey(), true)
  return ids
}

/** Built-in favorites use one role-scoped server list and one local detail cache. */
export async function toggleFavorite(id, shownDetail = null) {
  if (!Number.isInteger(id) || id < 1) throw new Error('菜谱编号无效。')
  const ids = await loadFavorites()
  const saved = ids.includes(id)
  const detail = !saved ? shownDetail || await api(`/recipes/${id}?servings=${getProfile().servings}`) : null
  await withGuestCredential(true, token => api(`/plaza/favorites/${id}`, saved ? undefined : {},
    { method: saved ? 'DELETE' : 'PUT', headers: header(token) }))
  setFavorite(detail || { dish: { id } }, !saved)
  const next = saved ? ids.filter((item) => item !== id) : [id, ...ids]
  cacheFavorites(next)
  return !saved
}

export const topicalFallback = '专题内容来自菜谱库的真实字段，没有结果时不会展示空卡片。'
