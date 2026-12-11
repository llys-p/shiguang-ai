import { roleStorageKey } from './roles'
import { api } from './kitchen'
import { guestCredential, withGuestCredential } from './guest-plan'

const key = () => roleStorageKey('targetAdjustment')
let cache = null
export function invalidateTargetAdjustmentCache() { cache = null }
export function readTargetAdjustment() {
  const saved = uni.getStorageSync(key())
  return saved && Number.isInteger(saved.deltaKcal) && Math.abs(saved.deltaKcal) <= 100 ? saved : null
}
export function clearTargetAdjustment() { uni.removeStorageSync(key()); cache = null }
export function confirmTargetAdjustment(review, goal) {
  if (!review?.ready || !review.deltaKcal || !Number.isInteger(review.beforeKcal) ||
    Math.abs(review.deltaKcal) > Math.min(100, Math.round(review.beforeKcal * .05)))
    throw new Error('当前没有可确认的安全调整建议。')
  const saved = { goal, baselineKcal: review.beforeKcal, deltaKcal: review.deltaKcal, acceptedAt: new Date().toISOString() }
  uni.setStorageSync(key(), saved)
  return saved
}
export function applyTargetAdjustment(energy, goal) {
  const saved = readTargetAdjustment()
  if (!saved || saved.goal !== goal || energy?.status !== 'READY' ||
    Math.abs(energy.targetKcal - saved.baselineKcal) > saved.baselineKcal * .1) return energy
  const targetKcal = energy.targetKcal + saved.deltaKcal
  const fatGrams = Math.round(targetKcal * .30 / 9)
  const carbGrams = Math.max(0, Math.round((targetKcal - energy.proteinGrams * 4 - fatGrams * 9) / 4))
  return { ...energy, targetKcal, fatGrams, carbGrams, fiberGrams: Math.round(targetKcal / 1000 * 14),
    notes: [...(energy.notes || []), `已由用户确认的小幅目标调整 ${saved.deltaKcal > 0 ? '+' : ''}${saved.deltaKcal} kcal；初始预测 ${energy.targetKcal} kcal。`],
    adjustment: saved }
}

/** Server-confirmed version is authoritative. Pre-V4.2 local adjustment remains readable. */
export async function applyCurrentTargetAdjustment(energy, goal) {
  const roleKey = key()
  const credential = await guestCredential(false)
  if (!credential) return applyTargetAdjustment(energy, goal)
  try {
    if (!cache || cache.roleKey !== roleKey || Date.now() - cache.at > 10000) {
      const { result } = await withGuestCredential(false, token => api('/energy/calibrations/current', undefined,
        { method: 'GET', headers: { Authorization: `Bearer ${token}` } }))
      cache = { roleKey, at: Date.now(), value: result }
    }
    const current = cache.value
    if (current.active) {
      const saved = { goal: current.goal, baselineKcal: current.baselineTarget,
        deltaKcal: current.deltaKcal, acceptedAt: current.effectiveDate, reviewId: current.reviewId }
      uni.setStorageSync(roleKey, saved)
      if (current.result?.targetKcal && energy.targetKcal === current.baselineTarget && goal === current.goal)
        return { ...current.result, adjustment: saved }
      return applyTargetAdjustment(energy, goal)
    }
    if (current.reviewId) clearTargetAdjustment()
  } catch { /* The baseline remains available if the local preview temporarily loses its service. */ }
  return applyTargetAdjustment(energy, goal)
}
