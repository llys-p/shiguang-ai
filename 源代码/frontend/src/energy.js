import { api } from './kitchen'
import { readBodyProfile, latestWeight } from './body-profile'
import { readWellness } from './wellness'
import { effectiveGoal } from './goal-periods'
import { todayDate, planNutritionFood } from './meal-plan'
import { withGuestCredential } from './guest-plan'
import { applyCurrentTargetAdjustment, invalidateTargetAdjustmentCache } from './target-adjustment'

export function energyInput(date = todayDate()) {
  const body = readBodyProfile()
  const weight = latestWeight(body, readWellness(), date)
  const activityMap = { light: 'LOW_ACTIVE', moderate: 'ACTIVE', vigorous: 'VERY_ACTIVE' }
  const hasQuestionnaire = body.sedentary != null || body.averageSteps != null || body.dailyMovement != null || body.workoutsPerWeek != null
  return {
    age: body.age, heightCm: body.heightCm, weightKg: weight?.weightKg ?? body.weightKg,
    formulaSex: body.formulaSex, activityLevel: body.activityLevel || (hasQuestionnaire ? null : activityMap[body.activity] || null),
    sedentary: body.sedentary ?? null, averageSteps: body.averageSteps ?? null,
    dailyMovement: body.dailyMovement || null, workoutsPerWeek: body.workoutsPerWeek ?? null,
    workoutMinutes: body.workoutMinutes ?? null, workoutType: body.workoutType || null,
    workoutIntensity: body.workoutIntensity || null, strengthTraining: body.strengthTraining ?? null,
    special: body.special, goal: effectiveGoal(date), targetWeightKg: body.targetWeightKg ?? null,
    bodyFatPercent: body.bodyFatPercent ?? null, waistCm: body.waistCm ?? null,
  }
}

export async function estimateCurrentEnergy(date = todayDate()) {
  const estimate = await api('/energy/estimate', energyInput(date))
  return estimate.status === 'READY' ? applyCurrentTargetAdjustment(estimate, effectiveGoal(date)) : estimate
}

export async function saveCurrentEnergy(date = todayDate()) {
  const input = energyInput(date)
  const saved = (await withGuestCredential(true, credential => api('/energy/profile', input,
    { method: 'PUT', headers: { Authorization: `Bearer ${credential}` } }))).result
  invalidateTargetAdjustmentCache()
  return saved
}

export async function energyHistory() {
  return (await withGuestCredential(true, credential => api('/energy/history', undefined,
    { method: 'GET', headers: { Authorization: `Bearer ${credential}` } }))).result
}

export async function nutritionSummary(foods, includeItems = false) {
  return api('/nutrition/summary', { foods, includeItems })
}

export function actualFoods(date, entries, eaten, diary) {
  const planned = new Map(entries.filter(entry => entry.date === date).map(entry => [entry.key, entry]))
  return [
    ...(diary.foods || []).map(food => ({ name: food.name, grams: food.grams })),
    ...eaten.filter(row => row.date === date).map(row => {
      const entry = planned.get(row.key)
      if (row.nutritionFood) return row.nutritionFood
      if (entry) return planNutritionFood(entry.detail, row.servings || 1)
      if (!Number.isInteger(row.dishId) || row.dishId < 1) {
        return { name: row.title, unquantified: true }
      }
      return { recipeId: row.dishId, servings: 1, portion: row.servings || 1 }
    }),
  ]
}
