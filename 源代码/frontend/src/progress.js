import { isPlanDate, planMeals, planNutritionFood, planWeekDates, todayDate } from './meal-plan'
import { foodGroupTotals } from './wellness'

import { roleStorageKey } from './roles'
const eatenKey = () => roleStorageKey('actualMeals')
const feedbackKey = () => roleStorageKey('recipeFeedback')
const validMeal = meal => planMeals.some(item => item.id === meal)

export function readActualMeals() {
  let rows
  try { rows = uni.getStorageSync(eatenKey()) }
  catch { throw new Error('无法读取实际进食记录。') }
  if (rows === '' || rows == null) return []
  if (!Array.isArray(rows) || !rows.every(row => typeof row?.key === 'string' && !!row.key &&
      isPlanDate(row.date) && validMeal(row.meal) && typeof row.title === 'string' &&
      row.title.length > 0 && Number.isInteger(row.dishId) &&
      (row.servings == null || Number.isFinite(row.servings) && row.servings > 0 && row.servings <= 12)) ||
      new Set(rows.map(row => row.key)).size !== rows.length)
    throw new Error('实际进食记录无法读取。')
  return rows.map(row => ({ ...row }))
}

function saveActualMeals(rows) {
  try { uni.setStorageSync(eatenKey(), rows) }
  catch { throw new Error('实际进食记录未能保存。') }
  return rows
}

export function recordEaten(entry, servings = 1) {
  return recordMeal([{entry,servings}])
}

export function recordMeal(items) {
  const rows = readActualMeals()
  const saved = new Map(readLeftovers().map(row=>[row.key,row.amount]))
  for (const {entry,servings} of items) {
    if (!entry?.key || !isPlanDate(entry.date) || entry.date > todayDate() || !validMeal(entry.meal) ||
        !Number.isInteger(entry.detail?.dish?.id) || !entry.detail.dish.title ||
        !Number.isFinite(servings) || servings <= 0 || servings > 12)
      throw new Error('菜谱计划信息不完整。')
    if (rows.some(row => row.key === entry.key)) continue
    if (saved.has(entry.key) && saved.get(entry.key)+servings>entry.detail.servings)
      throw new Error('已吃和留餐合计不能超过制作份量，请先核对留餐备忘')
    if (entry.leftoverKey && servings > entry.leftoverPortion)
      throw new Error('这份留餐只有 ' + entry.leftoverPortion + ' 人份')
    rows.push({ ...(entry.leftoverKey ? {leftoverKey:entry.leftoverKey} : {}), key: entry.key, date: entry.date, meal: entry.meal,
      dishId: entry.detail.dish.id, title: entry.detail.dish.title, servings,
      ingredients:entry.detail.ingredients.map(({id,name})=>({id,name})),
      nutritionFood: planNutritionFood(entry.detail, servings) })
  }
  return saveActualMeals(rows)
}

export function readLeftovers() {
  const rows = uni.getStorageSync(roleStorageKey('leftovers')) || []
  if (!Array.isArray(rows)) throw new Error('无法读取留餐记录')
  return rows
}

export function setLeftover(entry, amount) {
  const rows = readLeftovers().filter(row=>row.key!==entry.key)
  if (amount !== null) {
    if (!Number.isFinite(amount) || amount <= 0 || amount > entry.detail.servings)
      throw new Error('请填写实际剩余份量，最多 ' + entry.detail.servings + ' 人份')
    rows.push({key:entry.key,title:entry.detail.dish.title,date:todayDate(),amount,detail:entry.detail})
  }
  uni.setStorageSync(roleStorageKey('leftovers'),rows)
  return rows
}

export function undoEaten(key) {
  return saveActualMeals(readActualMeals().filter(row => row.key !== key))
}

export function readRecipeFeedback() {
  let rows
  try { rows = uni.getStorageSync(feedbackKey()) }
  catch { throw new Error('无法读取菜谱反馈。') }
  if (rows === '' || rows == null) return []
  if (!Array.isArray(rows) || !rows.every(row => Number.isInteger(row?.dishId) &&
      ['like', 'neutral', 'dislike'].includes(row.rating) && isPlanDate(row.date)) ||
      new Set(rows.map(row => row.dishId)).size !== rows.length)
    throw new Error('菜谱反馈无法读取。')
  return rows.map(row => ({ ...row }))
}

export function rateRecipe(dishId, rating, detail) {
  if (!Number.isInteger(dishId) || !['like', 'neutral', 'dislike', 'clear'].includes(rating))
    throw new Error('反馈内容无效。')
  const rows = readRecipeFeedback().filter(row => row.dishId !== dishId)
  if (rating !== 'clear') rows.push({ dishId, rating, date: todayDate(),
    ...(detail?.dish?.id === dishId ? {title:detail.dish.title, ingredients:detail.ingredients.map(({id,name,grams})=>({id,name,grams}))} : {}) })
  try { uni.setStorageSync(feedbackKey(), rows) }
  catch { throw new Error('菜谱反馈未能保存。') }
  return rows
}

export function weekSummary(anchor, planned, eaten, wellness, household, feedback) {
  const dates = planWeekDates(anchor)
  const inWeek = date => dates.includes(date)
  const planRows = planned.filter(row => inWeek(row.date))
  const eatenRows = eaten.filter(row => inWeek(row.date))
  const diary = dates.map(date => ({ date, day: wellness.days[date] || { foods: [], physical: null } }))
  const loggedDays = diary.filter(({ date, day }) => day.foods.length || eatenRows.some(row => row.date === date)).length
  const totals = Object.fromEntries(Object.keys(foodGroupTotals([])).map(id => [id, 0]))
  let activityMinutes = 0
  for (const { day } of diary) {
    const dayTotals = foodGroupTotals(day.foods)
    for (const [id, grams] of Object.entries(dayTotals)) totals[id] += grams
    activityMinutes += day.physical?.activityMinutes || 0
  }
  const completed = planRows.filter(row => eatenRows.some(actual => actual.key === row.key)).length
  const cooked = planRows.filter(row => household.cooked.includes(row.key)).length
  const achievements = []
  if (loggedDays >= 1) achievements.push('开始记录饮食')
  if (loggedDays >= 3) achievements.push('本周记录 3 天')
  if (completed >= 3) achievements.push('按计划吃过 3 餐')
  if (cooked >= 2) achievements.push('亲手做过 2 道计划菜')
  return { dates, planned: planRows.length, completed, cooked, loggedDays, eaten: eatenRows.length,
    activityMinutes, groups: totals, liked: feedback.filter(row => row.rating === 'like').length,
    disliked: feedback.filter(row => row.rating === 'dislike').length, achievements }
}
