import { roleStorageKey } from './roles'

const key = () => roleStorageKey('targetAdjustment')
export function readTargetAdjustment() {
  const saved = uni.getStorageSync(key())
  return saved && Number.isInteger(saved.deltaKcal) && Math.abs(saved.deltaKcal) <= 100 ? saved : null
}
export function clearTargetAdjustment() { uni.removeStorageSync(key()) }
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
  return { ...energy, targetKcal, carbGrams: Math.max(0, Math.round(energy.carbGrams + saved.deltaKcal / 4)),
    notes: [...(energy.notes || []), `已由用户确认的小幅目标调整 ${saved.deltaKcal > 0 ? '+' : ''}${saved.deltaKcal} kcal；初始预测 ${energy.targetKcal} kcal。`],
    adjustment: saved }
}
