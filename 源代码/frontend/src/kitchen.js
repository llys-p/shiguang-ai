import {atlasRow, atlasDetail} from './atlas-recipes'
import { applyCookingSteps } from './cookbook-guide'
import { request as appRequest, apiRoot, connectionError } from './preview-request'
import { isCustomIngredientId, readHousehold } from './household'
import { currentRole, updateRole, roleStorageKey } from './roles'
import { aiRequestHeaders } from './ai-settings'


export function cookbookImage(name) {
  let origin = ''
  // #ifdef MP-WEIXIN
  origin = apiRoot.replace(/\/api\/?$/, '')
  // #endif
  return origin + '/static/web/cookbook/' + name
}

function serviceError(path, status) {
  if (path !== '/plan-sessions' && !path.startsWith('/ai/')) return ''
  const service = path === '/plan-sessions' ? '会话服务' : 'AI 服务'
  if (status === 403 || status === 404) return service + '未接通，请检查预览版本和服务地址（' + status + '）。'
  if (status === 429) return '请求较多，请稍等再试。'
  if (status === 408 || status === 504) return service + '响应超时，请稍后重试。'
  if (status >= 500) return service + '暂时不可用（' + status + '），请稍后重试。'
  if (status === 400 || status === 422) return '消息或附带资料未通过校验，请缩短内容或新建对话。'
  return ''
}

export function api(path, data, options = {}) {
  // Local editorial rows share the existing detail page, not the server id namespace.
  if (data===undefined && (!options.method || options.method==='GET')) {
    const match=/^\/recipes\/(\d+)(?:\?servings=(\d+))?$/.exec(path)
    if(match && atlasRow(match[1])) return Promise.resolve(applyCookingSteps(atlasDetail(match[1],match[2],readHousehold())))
  }
  let guestHeader = {}
  try {
    const token = uni.getStorageSync(roleStorageKey('planGuestToken'))
    if (typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)) guestHeader = { Authorization: `Bearer ${token}` }
  } catch { /* 本机存储不可用时按未登录请求，公开菜谱仍可读取 */ }
  return new Promise((resolve, reject) =>
    appRequest({
      url: apiRoot + path,
      method: options.method || (data === undefined ? 'GET' : 'POST'),
      header: { ...aiRequestHeaders(path), ...guestHeader, ...(options.headers || {}) },
      data,
      timeout: options.timeout || (path === '/ai/workbench' ? 60000 : path === '/food-recognition' ? 45000 : 22000),
      success: (r) => {
        if (r.statusCode >= 200 && r.statusCode < 300) resolve(/^\/recipes\/\d+(?:\?|$)/.test(path) && data===undefined && (!options.method||options.method==='GET') ? applyCookingSteps(r.data) : r.data)
        else {
          const photoMessage = path === '/food-recognition' && typeof r.data?.message === 'string'
            ? r.data.message.slice(0, 100) : ''
          const error = new Error(photoMessage || serviceError(path, r.statusCode) || (r.statusCode === 422
            ? '这项食材暂时没有符合当前忌口的替换方案。'
            : r.statusCode === 409 ? '这道菜已经安排在所选餐次。'
              : r.statusCode === 401 ? '计划身份已失效，请重新打开当前角色。'
                : '请求未完成，请检查选择后重试。'))
          error.statusCode = r.statusCode
          reject(error)
        }
      },
      fail: err => reject(new Error(connectionError(err))),
    }),
  )
}
const tabPages = new Set(['home', 'plan', 'plaza', 'pantry', 'personal'])
export function go(path) {
  const [page, query = ''] = path.split('?')
  if (tabPages.has(page)) {
    if (page === 'pantry') {
      const week = query.match(/(?:^|&)week=(\d{4}-\d{2}-\d{2})(?:&|$)/)?.[1]
      if (week) uni.setStorageSync('sg.pendingShoppingWeek', week)
    }
    if (page === 'plan') {
      const date = query.match(/(?:^|&)date=([^&]+)/)?.[1]
      if (date) uni.setStorageSync('sg.pendingPlanDate', decodeURIComponent(date))
    }
    // #ifdef MP-WEIXIN
    return uni.reLaunch({ url: '/pages/' + page })
    // #endif
    // #ifndef MP-WEIXIN
    return uni.switchTab({ url: '/pages/' + page })
    // #endif
  }
  return uni.navigateTo({ url: '/pages/' + path })
}
export const toast = (title) => uni.showToast({ title, icon: 'none' })
const DEFAULT_PROFILE = { servings: 2, tools: [1], avoid: [] }
const DEFAULT_INGREDIENTS = [2, 3]

function readStorage(key) {
  try {
    return uni.getStorageSync(key)
  } catch {
    throw new Error('本机存储读取失败，请重试。')
  }
}

function writeStorage(key, value) {
  try {
    uni.setStorageSync(key, JSON.parse(JSON.stringify(value)))
  } catch {
    throw new Error('本机存储写入失败，请检查剩余空间。')
  }
}

const isValidServings = (value) =>
  Number.isInteger(value) && value >= 1 && value <= 12
const isValidId = (value) => Number.isInteger(value) && value > 0
const uniqueIds = (values) => [...new Set(values)]

export function getProfile() {
  const saved = readStorage(roleStorageKey('profile'))
  const profile = saved || readStorage(roleStorageKey('query')) || DEFAULT_PROFILE
  const tools = Array.isArray(profile.tools)
    ? profile.tools.filter(isValidId)
    : []
  const avoid = Array.isArray(saved?.avoid) ? saved.avoid.filter(isValidId) : []
  const allergies = Array.isArray(saved?.allergies) ? saved.allergies.filter(isValidId) : []
  const likes = Array.isArray(saved?.likes) ? saved.likes.filter(isValidId) : []
  const dislikes = Array.isArray(saved?.dislikes) ? saved.dislikes.filter(isValidId) : []
  return {
    servings: isValidServings(profile.servings)
      ? profile.servings
      : DEFAULT_PROFILE.servings,
    tools: uniqueIds(tools.length ? tools : DEFAULT_PROFILE.tools),
    avoid: uniqueIds([...avoid, ...allergies]),
    exclusions: uniqueIds(avoid),
    allergies: uniqueIds(allergies),
    likes: uniqueIds(likes),
    dislikes: uniqueIds(dislikes),
    flavors: saved?.flavors || [],
    dislikedNames: saved?.dislikedNames || [],
    diningStyle: saved?.diningStyle || '',
    cookingLevel: saved?.cookingLevel || '',
    budgetPreference: currentRole().budget === 'light' ? 'economy' : currentRole().budget,
  }
}

export function saveProfile(input) {
  const { servings, tools, likes = [], dislikes = [], allergies = [], flavors = [],
    dislikedNames = [], diningStyle = '', cookingLevel = '', budgetPreference } = input
  const avoid = input.exclusions ?? input.avoid
  if (!Array.isArray(allergies) || !allergies.every(isValidId)) throw new Error('请检查过敏食材。')
  if (!isValidServings(servings)) throw new Error('常用人数须为 1 至 12 人。')
  if (!Array.isArray(tools) || !tools.length || !tools.every(isValidId)) {
    throw new Error('请至少选择一件常用厨具。')
  }
  if (!Array.isArray(avoid) || !avoid.every(isValidId)) {
    throw new Error('长期忌口保存失败，请检查选择后重试。')
  }
  if (!Array.isArray(likes) || !likes.every(isValidId) ||
      !Array.isArray(dislikes) || !dislikes.every(isValidId))
    throw new Error('食物偏好保存失败，请检查选择后重试。')
  if (likes.some(id => avoid.includes(id) || allergies.includes(id) || dislikes.includes(id)))
    throw new Error('同一种食材不能同时设为喜欢和忌口或不喜欢。')
  const budget = budgetPreference === 'economy' ? 'light' : budgetPreference
  const role = currentRole()
  const previous = readStorage(roleStorageKey('profile'))
  writeStorage(roleStorageKey('profile'), {
    allergies: uniqueIds(allergies), flavors, dislikedNames, diningStyle, cookingLevel,
    servings,
    tools: uniqueIds(tools),
    avoid: uniqueIds(avoid),
    likes: uniqueIds(likes),
    dislikes: uniqueIds(dislikes),
  })
  if (budget !== undefined && budget !== role.budget) {
    try { updateRole(role.id, { budget }) }
    catch (error) {
      if (previous) writeStorage(roleStorageKey('profile'), previous)
      else uni.removeStorageSync(roleStorageKey('profile'))
      throw error
    }
  }
}

function mealDefaults(query, profile) {
  return {
    servings: profile.servings,
    ingredients: [...(query?.ingredients || DEFAULT_INGREDIENTS)],
    tools: [...profile.tools],
    avoid: [],
    priorityIngredients: [...(query?.priorityIngredients || [])],
    mustUse: [...(query?.mustUse || [])],
  }
}

export function newMealSelection() {
  return mealDefaults(readStorage(roleStorageKey('query')), getProfile())
}

export function submittedMealSelection() {
  const query = readStorage(roleStorageKey('query'))
  if (!query) return mealDefaults(null, getProfile())
  return {
    servings: query.servings,
    ingredients: [...query.ingredients],
    tools: [...query.tools],
    avoid: [...(query.avoid || [])],
    priorityIngredients: [...(query.priorityIngredients || [])],
    mustUse: [...(query.mustUse || [])],
    ...(query.stockGrams ? { stockGrams: { ...query.stockGrams } } : {}),
  }
}

export function selection() {
  const profile = getProfile()
  const query = submittedMealSelection()
  return { ...query, avoid: uniqueIds([...query.avoid, ...profile.avoid]) }
}

export function saveSelection({ servings, ingredients, tools, avoid, stockGrams, priorityIngredients, mustUse }) {
  writeStorage(roleStorageKey('query'), {
    servings, ingredients, tools, avoid,
    priorityIngredients: priorityIngredients || [],
    mustUse: mustUse || [],
    ...(stockGrams ? { stockGrams } : {}),
  })
}
export function library() {
  const saved = readStorage(roleStorageKey('library'))
  return {
    ...saved,
    favorites: saved?.favorites || [],
    custom: saved?.custom || [],
  }
}
function persist(list) {
  writeStorage(roleStorageKey('library'), list)
}
export function toggleFavorite(detail) {
  const lib = library()
  const exists = lib.favorites.some((d) => d.dish.id === detail.dish.id)
  return setFavorite(detail, !exists)
}
export function setFavorite(detail, saved) {
  const lib = library()
  lib.favorites = lib.favorites.filter((d) => d.dish.id !== detail.dish.id)
  if (saved) lib.favorites.unshift(detail)
  persist(lib)
  return saved
}
export function saveCustom(detail) {
  const lib = library()
  if (
    lib.custom.some(
      (entry) => JSON.stringify(entry.detail) === JSON.stringify(detail),
    )
  )
    return
  const key = customKey(lib)
  lib.custom.unshift({ key, detail })
  persist(lib)
}

function customKey(lib) {
  const base =
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
  let key = base
  let suffix = 1
  while (lib.custom.some((entry) => entry.key === key)) key = base + '-' + suffix++
  return key
}

export function tutorialUrl(value) {
  const url = typeof value === 'string' ? value.trim() : ''
  if (!url || /[\s\\\u0000-\u001f\u007f]/.test(url)) return ''
  const parts = /^https?:\/\/([^/?#:]+)(?::(\d{1,5}))?(?:[/?#].*)?$/i.exec(url)
  if (!parts || Number(parts[2]) > 65535) return ''
  const host = parts[1].replace(/\.$/, '')
  if (!host || !host.split('.').every((label) =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label),
  )) return ''
  if (typeof URL === 'function') {
    try {
      new URL(url)
    } catch {
      return ''
    }
  }
  return url
}

export function recipeIngredientOptions(catalogIngredients, existingIngredients = []) {
  const options = new Map(catalogIngredients.map((item) => [item.id, item]))
  for (const item of existingIngredients) {
    if (isCustomIngredientId(item.id)) options.set(item.id, item)
  }
  for (const item of readHousehold().custom) options.set(item.id, item)
  return [...options.values()]
}

export function saveAuthoredRecipe(draft, catalog, key = '') {
  const title = draft.title.trim()
  const intro = draft.intro.trim()
  const servings = Number(draft.servings)
  const minutes = Number(draft.minutes)
  if (!title || title.length > 40) throw new Error('请填写 40 字以内的菜谱名称。')
  if (!isValidServings(servings)) throw new Error('人数须为 1 至 12 人。')
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
    throw new Error('预计用时须为 1 至 1440 分钟。')
  }
  const lib = library()
  const existing = lib.custom.find((entry) => entry.key === key)
  if (key && !existing?.authored) throw new Error('本机没有找到这道自建菜谱。')
  const ingredientOptions = recipeIngredientOptions(catalog.ingredients, existing?.detail.ingredients)
  if (!draft.ingredients.length) throw new Error('请添加至少一种食材。')
  const ingredients = draft.ingredients.map(({ id, grams }) => {
    const item = ingredientOptions.find((ingredient) => ingredient.id === id)
    const amount = Number(grams)
    if (!item) throw new Error('请为每行选择食材。')
    if (!Number.isInteger(amount) || amount < 1 || amount > 50000) {
      throw new Error('请填写 1 至 50000 之间的整数克数。')
    }
    return { id, name: item.name, grams: amount }
  })
  if (uniqueIds(ingredients.map(({ id }) => id)).length !== ingredients.length) {
    throw new Error('同一种食材只需填写一次，请合并克数。')
  }
  const steps = draft.steps.map((step) => step.trim())
  if (!steps.length || steps.some((step) => !step || step.length > 300)) {
    throw new Error('请填写每一步做法，每步最多 300 字。')
  }
  const { url, platform, author } = draft.tutorial
  let tutorial
  if (url.trim() || platform.trim() || author.trim()) {
    const link = tutorialUrl(url)
    if (!link || !platform.trim()) {
      throw new Error('请填写教程平台和有效的 http 或 https 链接。')
    }
    tutorial = { url: link, platform: platform.trim(), author: author.trim() }
  }
  const id = existing?.detail.dish.id ??
    lib.custom.reduce((minimum, entry) => Math.min(minimum, entry.detail.dish.id), 0) - 1
  const detail = {
    dish: { id, title, minutes, intro },
    servings,
    ingredients,
    tools: catalog.tools.filter((tool) => draft.tools.includes(tool.id)),
    steps,
    ...(tutorial ? { tutorial } : {}),
  }
  const entry = { key: key || customKey(lib), authored: true, detail }
  if (existing) lib.custom = lib.custom.map((item) => item.key === key ? entry : item)
  else lib.custom.unshift(entry)
  persist(lib)
  return entry
}
