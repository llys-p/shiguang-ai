import { currentRole, roleStorageKey } from './roles'
import { getProfile, library, selection } from './kitchen'
import { stockSignals, readHousehold } from './household'
import { effectiveGoal } from './goal-periods'
import { getPlanEntries, todayDate } from './meal-plan'
import { readBodyProfile, latestWeight } from './body-profile'
import { readWellness, foodGroupTotals } from './wellness'
import { tasteProfile, leftoverOptions } from './meal-advice'
import { memoryContext } from './ai-memory'

const MAX_PLAN = 50
const MAX_HISTORY_DAYS = 7
const MEAL_ORDER = { breakfast: 0, lunch: 1, dinner: 2 }

const clone = value => value == null ? value : JSON.parse(JSON.stringify(value))
const stable = value => JSON.stringify(value, (_, v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v
  return Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]]))
})
const digest = value => {
  let hash = 2166136261
  for (const char of stable(value)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619) }
  return (hash >>> 0).toString(16)
}

function safe(read, fallback) {
  try { return read() } catch { return fallback }
}

/** A bounded, read-only snapshot assembled from the existing business modules. */
export function buildWorkbenchContext({ date = todayDate(), includeHistory = false } = {}) {
  const role = clone(currentRole())
  const profile = clone(getProfile())
  const body = clone(readBodyProfile())
  const wellness = clone(readWellness())
  const household = clone(readHousehold())
  const signals = stockSignals(household, date)
  const plan = clone(getPlanEntries())
  const day = wellness.days?.[date] || { foods: [], physical: null }
  const recentDays = includeHistory
    ? Object.entries(wellness.days || {}).filter(([key]) => key <= date).sort(([a], [b]) => b.localeCompare(a)).slice(0, MAX_HISTORY_DAYS)
    : []
  const snapshot = {
    role: { id: role.id, name: role.name, budget: role.budget, habits: role.habits, note: role.note },
    profile,
    body: { ...body, latestWeight: safe(() => latestWeight(body, wellness, date), null) },
    goal: effectiveGoal(date),
    household: { stock: signals.stock, priority: signals.priority, custom: household.custom.filter(item => !household.storage?.[item.id]?.expires || household.storage[item.id].expires >= date), customLinks: household.customLinks || {} },
    today: { date, foods: day.foods || [], physical: day.physical || null, totals: foodGroupTotals(day.foods || []) },
    plan: plan.filter(entry => entry.date >= date).sort((a, b) => a.date.localeCompare(b.date) || (MEAL_ORDER[a.meal] ?? 9) - (MEAL_ORDER[b.meal] ?? 9) || String(a.key).localeCompare(String(b.key))).slice(0, MAX_PLAN),
    selection: clone(selection()),
    library: { favorites: clone(library().favorites) },
  }
  if (includeHistory) snapshot.recentDays = recentDays.map(([key, value]) => ({ date: key, ...clone(value) }))
  snapshot.meta = { generatedAt: new Date().toISOString(), source: 'local-business-modules', hash: digest(snapshot) }
  return snapshot
}

export function contextHash(context) { return context?.meta?.hash || digest(context) }
export function cloneContext(context) { return clone(context) }

// Narrow wire-format context for POST /api/ai/workbench. Deliberately omits
// private notes and nutrition fields when the local data has no verified kcal.
export function buildAiContext({ date = todayDate() } = {}) {
  const full = buildWorkbenchContext({ date })
  const profile = full.profile || {}
  const body = full.body || {}
  const selectionData = full.selection || {}
  const declaredTools = safe(() => {
    const stored = uni.getStorageSync(roleStorageKey('profile')) || uni.getStorageSync(roleStorageKey('query'))
    return Array.isArray(stored?.tools) && stored.tools.length ? profile.tools : undefined
  }, undefined)
  const taste = safe(()=>tasteProfile(profile,date),null)
  const extra = (taste?.notes || []).map(content=>({type:content.startsWith('喜欢：') || content.startsWith('不喜欢：') ? 'PREFERENCE' : 'INFERRED',source:'meal_history',content:content.slice(0,120)}))
  for (const row of safe(()=>leftoverOptions(),[]).slice(0,3)) {
    extra.push({type:'TEMPORARY',source:'leftover',expiresAt:row.target,
      content:(row.label+'可搭配留餐「'+row.title.slice(0,40)+'」余'+row.amount+'份。先确认保存情况，只推荐配菜，不要重复制作、扣库存或直接排入计划。').slice(0,120)})
  }
  const result = {
    roleName: full.role.name,
    budget: profile.budgetPreference === 'economy' ? 'light' : full.role.budget,
    habits: [
      profile.dislikedNames?.length ? '不喜欢' + profile.dislikedNames.join('、') : '',
      profile.flavors?.length ? '口味' + profile.flavors.join('、') : '',
      profile.diningStyle, profile.cookingLevel, full.role.habits,
    ].filter(Boolean).join('，').slice(0, 60),
    servings: profile.servings,
    tools: declaredTools,
    avoid: profile.avoid,
    stockGrams: full.household.stock,
    customStock: (full.household.custom || []).filter(item => item.grams > 0).slice(0, 100)
      .map(item => ({ name: String(item.name).slice(0, 40), grams: item.grams })),
    goal: full.goal,
    likedIngredients: taste?.likes || profile.likes,
    dislikedIngredients: profile.dislikes,
    priorityIngredients: [...new Set([...(selectionData.priorityIngredients || []), ...full.household.priority])].filter(id => full.household.stock[id] > 0).slice(0,100),
    profile: {
      heightCm: body.heightCm,
      weightKg: body.latestWeight?.weightKg ?? body.weightKg,
      age: body.age,
      gender: body.formulaSex === 'female' ? 'FEMALE' : body.formulaSex === 'male' ? 'MALE' : 'UNSPECIFIED',
      activityLevel: body.activity,
      dietGoal: full.goal,
    },
    currentPlan: full.plan.map(item => `${item.date} ${item.meal}: ${item.detail?.dish?.title || ''}`).join('\n').slice(0, 1000),
    lastRecipeIds: full.plan.filter(item=>!item.detail?.atlasKey).map(item => item.detail?.dish?.id).filter(id => Number.isInteger(id) && id > 0).slice(0, 3),
    todayFoods: (full.today.foods || []).slice(0, 30).map(({ name, meal, group, grams }) => ({ name: String(name).slice(0, 60), meal, group, grams })),
    memories: [...safe(() => memoryContext(date), []),...extra].slice(0,20),
    todayPhysical: full.today.physical ? {
      trainingKind: full.today.physical.trainingKind,
      activityMinutes: full.today.physical.activityMinutes,
      activityKcal: full.today.physical.activityKcal,
      condition: full.today.physical.condition,
    } : null,
  }
  // Remove undefined values so the server can distinguish missing from zero.
  const strip = value => Array.isArray(value) ? value : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, strip(v)])) : value
  return strip(result)
}

