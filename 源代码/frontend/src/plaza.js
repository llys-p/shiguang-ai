import { api } from './kitchen'
import { roleStorageKey } from './roles'
import { guestCredential } from './guest-plan'
import { readRecipeFeedback } from './progress'

const recentKey = () => roleStorageKey('plazaRecent')
const favoriteKey = () => roleStorageKey('plazaFavorites')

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
    return Array.isArray(saved) ? saved.filter((id) => Number.isInteger(id) && id > 0) : []
  } catch {
    return []
  }
}

function cacheFavorites(ids) {
  try { uni.setStorageSync(favoriteKey(), ids) } catch { /* 服务器仍是收藏的准数据源 */ }
}

export async function loadHome() {
  const token = await guestCredential(false)
  const recent = recentViews().join(',')
  const liked = feedbackIds('like')
  const disliked = feedbackIds('dislike')
  const query = []
  if (recent) query.push('recent=' + recent)
  if (liked) query.push('liked=' + liked)
  if (disliked) query.push('disliked=' + disliked)
  const home = await api(`/plaza/home${query.length ? `?${query.join('&')}` : ''}`,
    undefined, { headers: header(token) })
  if (token) await loadFavorites()
  return home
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
  const token = await guestCredential(false)
  if (!token) return cachedFavorites()
  const result = await api('/plaza/favorites', undefined, { headers: header(token) })
  const ids = Array.isArray(result?.ids) ? result.ids.filter((id) => Number.isInteger(id)) : []
  cacheFavorites(ids)
  return ids
}

/** 收藏写入服务器数据库；本机缓存只用于离线时先显示状态。 */
export async function toggleFavorite(id) {
  if (!Number.isInteger(id) || id < 1) throw new Error('菜谱编号无效。')
  const token = await guestCredential(true)
  const current = cachedFavorites()
  const saved = current.includes(id)
  await api(`/plaza/favorites/${id}`, saved ? undefined : {},
    { method: saved ? 'DELETE' : 'PUT', headers: header(token) })
  const next = saved ? current.filter((item) => item !== id) : [id, ...current]
  cacheFavorites(next)
  return !saved
}

export const topicalFallback = '专题内容来自菜谱库的真实字段，没有结果时不会展示空卡片。'
