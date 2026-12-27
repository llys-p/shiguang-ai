import { atlasTopics, atlasGroupRows, atlasRow, atlasSize, atlasRecommendations, atlasMatches } from './atlas-recipes'
import { api, getProfile, library, setFavorite } from './kitchen'
import { roleStorageKey } from './roles'
import { guestCredential, withGuestCredential } from './guest-plan'
import { readRecipeFeedback } from './progress'
import { cookingInventory } from './household'
import { effectiveGoal } from './goal-periods'
import { todayDate } from './meal-plan'

const recentKey = () => roleStorageKey('plazaRecent')
const favoriteKey = () => roleStorageKey('plazaFavorites')
const unifiedKey = () => roleStorageKey('plazaFavoritesUnified')
const pendingFavorites = new Map()
function assertRole(key) {
  if (key !== favoriteKey()) throw new Error('当前角色已切换，请重试。')
}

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
  const role = favoriteKey()
  await loadFavorites().catch(() => cachedFavorites())
  assertRole(role)
  const recent = recentViews().filter(id=>!atlasRow(id)).join(',')
  const liked = feedbackIds('like')
  const disliked = feedbackIds('dislike')
  const query = []
  if (recent) query.push('recent=' + recent)
  if (liked) query.push('liked=' + liked)
  if (disliked) query.push('disliked=' + disliked)
  const profile = getProfile(), stock = cookingInventory().stock || {}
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
  let ratings=[];try{ratings=readRecipeFeedback()}catch{}
  const extras = atlasRecommendations({recent:recentViews(),favorites:cachedFavorites(),liked:ratings.filter(x=>x.rating==='like').map(x=>x.dishId),disliked:ratings.filter(x=>x.rating==='dislike').map(x=>x.dishId),avoid:profile.avoid,preferred:profile.likes,dislikedNames:profile.dislikedNames,stock})
  const guesses=[...(result.guesses||[])];guesses.splice(Math.min(3,guesses.length),0,...extras)
  return {...result, total:result.total+atlasSize, guesses, quickGroups:[...(result.quickGroups||[]).map(g=>g.key==='quick'?{...g,count:g.count+atlasMatches({maxMinutes:15}).length}:g),...atlasGroupRows],topics:[...(result.topics||[]),...atlasTopics]}
}

/** 口味标记只在本机，按菜谱编号交给「猜你喜欢」，不喜欢过的菜和相似菜会更少出现。 */
function feedbackIds(rating) {
  try {
    return readRecipeFeedback().filter((row) => row.rating === rating)
      .map((row) => row.dishId).filter(id=>!atlasRow(id)).slice(0, 20).join(',')
  } catch {
    return ''
  }
}

export async function loadFilters() {
  const value=await api('/plaza/filters');return {...value,kinds:[...(value.kinds||[]),...atlasGroupRows.map(g=>({value:g.key,label:g.label,count:g.count}))]}
}

async function serverSearch({ q = '', kind = '', flavor = '', maxMinutes = 0, tool = 0, topic = '', page = 1, size = 12 } = {}) {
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

// Merge by range, never replace the server's catalog. Do not miscount or repeat rows
// when a requested page crosses from one catalog to the other.
export async function searchRecipes(params={}) {
  const page=Math.max(1,Number(params.page)||1),size=Math.max(1,Math.min(30,Number(params.size)||12))
  const start=(page-1)*size, local=atlasMatches(params), localOnly=String(params.topic||'').startsWith('atlas-')||String(params.kind||'').startsWith('atlas-')
  if(localOnly) return {items:local.slice(start,start+size),total:local.length,page,size}
  if(!local.length)return serverSearch({...params,page,size})
  const blocks=new Map(), remote=async p=>{if(!blocks.has(p))blocks.set(p,serverSearch({...params,page:p,size}));return blocks.get(p)}
  const first=await remote(1),n=first.total||0,total=n+local.length, end=Math.min(total,start+size), items=[]
  // Without a query, preserve the original first twelve native recipes on the landing page.
  const localFirst=!!String(params.q||'').trim(), remoteStart=localFirst?local.length:0, localStart=localFirst?0:n
  for(let i=start;i<end;i++){if(i>=remoteStart && i<remoteStart+n){const j=i-remoteStart; const block=await remote(Math.floor(j/size)+1);if(block.items[j%size])items.push(block.items[j%size])}else items.push(local[i-localStart])}
  return {items,total,page,size}
}

export function loadFavorites() {
  const role = favoriteKey()
  if (!pendingFavorites.has(role)) {
    const request = syncFavorites(role).finally(() => pendingFavorites.delete(role))
    pendingFavorites.set(role, request)
  }
  return pendingFavorites.get(role)
}

async function syncFavorites(role) {
  const local = library().favorites.filter(item => Number.isInteger(item.dish?.id) && item.dish.id > 0 && !atlasRow(item.dish.id))
  const atlasIds=()=>library().favorites.map(item=>item.dish?.id).filter(id=>!!atlasRow(id))
  const localIds = cachedFavorites().filter(id=>!atlasRow(id))
  const existingToken = await guestCredential(false)
  assertRole(role)
  if (!existingToken && !localIds.length) return atlasIds()
  const { result, credential: token, renewed } = await withGuestCredential(Boolean(localIds.length), current =>
    api('/plaza/favorites', undefined, { headers: header(current) }))
  assertRole(role)
  const server = new Set(Array.isArray(result?.ids) ? result.ids.filter((id) => Number.isInteger(id) && id > 0) : [])
  const migrated = Boolean(uni.getStorageSync(unifiedKey())) && Boolean(existingToken) && !renewed
  if (!migrated) {
    for (const id of localIds) if (!server.has(id)) {
      await api(`/plaza/favorites/${id}`, {}, { method: 'PUT', headers: header(token) })
      assertRole(role)
      server.add(id)
    }
  }
  for (const item of local) if (!server.has(item.dish.id)) setFavorite(item, false)
  const known = new Set(local.map(item => item.dish.id))
  for (const id of server) if (!known.has(id)) {
    const detail = await api(`/recipes/${id}?servings=${getProfile().servings}`)
    assertRole(role)
    setFavorite(detail, true)
  }
  const ids = [...server,...atlasIds()]
  cacheFavorites(ids)
  uni.setStorageSync(unifiedKey(), true)
  return ids
}

/** Built-in favorites use one role-scoped server list and one local detail cache. */
export async function toggleFavorite(id, shownDetail = null) {
  if (atlasRow(id)) {
    const role=favoriteKey(),saved=library().favorites.some(d=>d.dish.id===id)
    const detail=shownDetail||await api('/recipes/'+id+'?servings='+getProfile().servings)
    assertRole(role);setFavorite(detail,!saved);cacheFavorites(cachedFavorites().filter(x=>x!==id).concat(!saved?[id]:[]));return !saved
  }
  if (!Number.isInteger(id) || id < 1) throw new Error('菜谱编号无效。')
  const role = favoriteKey()
  const ids = await loadFavorites()
  assertRole(role)
  const saved = ids.includes(id)
  const detail = !saved ? shownDetail || await api(`/recipes/${id}?servings=${getProfile().servings}`) : null
  assertRole(role)
  await withGuestCredential(true, token => api(`/plaza/favorites/${id}`, saved ? undefined : {},
    { method: saved ? 'DELETE' : 'PUT', headers: header(token) }))
  assertRole(role)
  setFavorite(detail || { dish: { id } }, !saved)
  const others = cachedFavorites().filter(item => item !== id)
  const next = saved ? others : [id, ...others]
  cacheFavorites(next)
  return !saved
}

export const topicalFallback = '专题内容来自菜谱库的真实字段，没有结果时不会展示空卡片。'
