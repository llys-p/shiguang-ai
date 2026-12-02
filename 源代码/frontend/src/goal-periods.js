import { isPlanDate, shiftPlanDate } from './meal-plan'
import { readWellness, wellnessGoals } from './wellness'

import { roleStorageKey } from './roles'
const storageKey = () => roleStorageKey('goalPeriods')
const goalIds = new Set(wellnessGoals.map(item => item.id))

function valid(entry) {
  return typeof entry?.key === 'string' && !!entry.key &&
    goalIds.has(entry.goal) && isPlanDate(entry.start) && isPlanDate(entry.end) &&
    entry.end >= entry.start && entry.end <= shiftPlanDate(entry.start, 90)
}

export function readGoalPeriods() {
  let entries
  try { entries = uni.getStorageSync(storageKey()) }
  catch { throw new Error('无法读取阶段目标，请重试。') }
  if (entries === '' || entries == null) return []
  if (!Array.isArray(entries) || !entries.every(valid) ||
      new Set(entries.map(item => item.key)).size !== entries.length)
    throw new Error('阶段目标数据无法读取。')
  return entries.map(item => ({ ...item }))
}

function persist(entries) {
  try { uni.setStorageSync(storageKey(), entries) }
  catch { throw new Error('阶段目标未能保存，请检查设备空间。') }
  return entries
}

export function saveGoalPeriod({ goal, start, end }) {
  const entry = { key: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10), goal, start, end }
  if (!valid(entry)) throw new Error('请选择目标及最长 90 天的有效日期。')
  return persist([...readGoalPeriods(), entry])
}

export function removeGoalPeriod(key) {
  return persist(readGoalPeriods().filter(item => item.key !== key))
}

export function effectiveGoal(date) {
  if (!isPlanDate(date)) throw new Error('推荐日期无效。')
  const wellness = readWellness()
  if (wellness.goal === 'RECOVERY' || wellness.days[date]?.physical?.condition === 'RESTRICTED')
    return 'RECOVERY'
  const current = readGoalPeriods()
    .map((item, index) => ({ ...item, index }))
    .filter(item => item.start <= date && item.end >= date)
    .sort((a, b) => b.start.localeCompare(a.start) || b.index - a.index)
  return current[0]?.goal || wellness.goal || 'BALANCE'
}
