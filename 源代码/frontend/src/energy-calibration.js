import { api } from './kitchen'
import { actualFoods, saveCurrentEnergy } from './energy'
import { getPlanEntries, shiftPlanDate, todayDate } from './meal-plan'
import { readActualMeals } from './progress'
import { readWellness } from './wellness'
import { withGuestCredential } from './guest-plan'
import { clearTargetAdjustment, invalidateTargetAdjustmentCache } from './target-adjustment'

const path = '/energy/calibrations'
const authorized = (credential, method = 'POST') => ({ method, headers: { Authorization: `Bearer ${credential}` } })

export function calibrationInput({ endDate = todayDate(), eatingDisorderRisk = false } = {}) {
  const wellness = readWellness(), plan = getPlanEntries(), eaten = readActualMeals()
  const dates = Array.from({ length: 28 }, (_, i) => shiftPlanDate(endDate, i - 27))
  const set = new Set(dates)
  const planned = plan.filter(entry => set.has(entry.date))
  const completed = planned.filter(entry => eaten.some(row => row.key === entry.key))
  return {
    endDate, eatingDisorderRisk: !!eatingDisorderRisk,
    plan: { planned: planned.length, completed: completed.length },
    days: dates.map(date => {
      const day = wellness.days[date] || { foods: [], physical: null }
      const p = day.physical || {}
      return { date, foodLogComplete: !!day.foodLogComplete,
        foods: actualFoods(date, plan, eaten, day), weightKg: p.weight ?? null,
        waistCm: p.waistCm ?? null, bodyFatPercent: p.bodyFatPercent ?? null,
        steps: p.steps ?? null, activityMinutes: p.activityMinutes ?? null,
        trainingKind: p.trainingKind || 'UNRECORDED', trainingCompleted: p.trainingCompleted === true,
        trainingPerformance: String(p.trainingPerformance || '').slice(0, 200) }
    }),
  }
}

export async function reviewCalibration(options = {}) {
  await saveCurrentEnergy()
  const input = calibrationInput(options)
  const { result } = await withGuestCredential(true, credential => api(path + '/review', input, authorized(credential)))
  return result
}

export async function decideCalibration(reviewId, action, options = {}) {
  if (!['ACCEPT', 'REJECT', 'DEFER'].includes(action)) throw new Error('请选择接受、拒绝或继续观察。')
  const currentInput = action === 'ACCEPT' ? calibrationInput(options) : null
  const { result } = await withGuestCredential(true, credential =>
    api(`${path}/${encodeURIComponent(reviewId)}/decision`, { action, currentInput }, authorized(credential)))
  invalidateTargetAdjustmentCache()
  if (action === 'ACCEPT') await currentCalibration()
  return result
}

export async function currentCalibration() {
  const { result } = await withGuestCredential(true, credential =>
    api(path + '/current', undefined, authorized(credential, 'GET')))
  invalidateTargetAdjustmentCache()
  return result
}

export async function calibrationHistory() {
  const { result } = await withGuestCredential(true, credential =>
    api(path + '/history', undefined, authorized(credential, 'GET')))
  return result
}

export async function resetCalibration() {
  const { result } = await withGuestCredential(true, credential =>
    api(path + '/reset', {}, authorized(credential)))
  clearTargetAdjustment()
  return result
}
