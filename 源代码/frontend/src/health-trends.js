import { shiftPlanDate, todayDate } from './meal-plan'
import { actualFoods, nutritionSummary } from './energy'

export const CALIBRATION_DAYS = 28
const mean = values => values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null
const round = (n, digits = 0) => Number(n.toFixed(digits))

export function trendSeries(wellness, end = todayDate(), count = 35) {
  const dates = Array.from({ length: count }, (_, i) => shiftPlanDate(end, i - count + 1))
  return dates.map(date => {
    const p = wellness.days[date]?.physical || {}
    const weights = Array.from({ length: 7 }, (_, i) => shiftPlanDate(date, i - 6))
      .map(day => wellness.days[day]?.physical?.weight).filter(n => Number.isFinite(n))
    return { date, weight: p.weight ?? null, average7: weights.length >= 4 ? round(mean(weights), 2) : null,
      waistCm: p.waistCm ?? null, bodyFatPercent: p.bodyFatPercent ?? null, steps: p.steps ?? null,
      activityMinutes: p.activityMinutes ?? null, trainingKind: p.trainingKind || 'UNRECORDED',
      strengthSets: p.strengthSets ?? null, trainingPerformance: p.trainingPerformance || '',
      trainingCompleted: p.trainingCompleted === true }
  })
}

export async function weeklyHealthReport(end, plan, eaten, wellness) {
  const today = todayDate()
  const dates = Array.from({ length: 7 }, (_, i) => shiftPlanDate(end, i - 6)).filter(date => date <= today)
  const daily = await Promise.all(dates.map(async date => {
    const day = wellness.days[date] || { foods: [], physical: null }
    const rows = actualFoods(date, plan, eaten, day)
    const nutrition = day.foodLogComplete && rows.length ? await nutritionSummary(rows) : null
    const covered = !!day.foodLogComplete && !!nutrition?.complete && nutrition.listedItems > 0
    return { date, loggedComplete: !!day.foodLogComplete, covered, listedItems: nutrition?.listedItems || 0,
      missing: nutrition?.missing || [], nutrition: covered ? nutrition.total : null, physical: day.physical }
  }))
  const covered = daily.filter(day => day.covered)
  const average = key => covered.length ? round(mean(covered.map(day => day.nutrition[key])), 1) : null
  const planned = plan.filter(row => dates.includes(row.date))
  const done = planned.filter(row => eaten.some(actual => actual.key === row.key))
  const first = daily.find(day => day.physical?.waistCm != null)?.physical.waistCm
  const last = [...daily].reverse().find(day => day.physical?.waistCm != null)?.physical.waistCm
  const stepDays = daily.filter(day => day.physical?.steps != null)
  const activityDays = daily.filter(day => day.physical?.activityMinutes != null)
  const plannedTraining = daily.filter(day => day.physical?.trainingKind && !['UNRECORDED', 'REST'].includes(day.physical.trainingKind))
  const trainingDays = plannedTraining.filter(day => day.physical.trainingCompleted === true)
  const previousDates = dates.map(date => shiftPlanDate(date, -7))
  const weightsFor = rows => rows.map(date => wellness.days[date]?.physical?.weight).filter(Number.isFinite)
  const currentWeights = weightsFor(dates), previousWeights = weightsFor(previousDates)
  const previousActivity = previousDates.map(date => wellness.days[date]?.physical?.activityMinutes).filter(Number.isFinite)
  const previousSteps = previousDates.map(date => wellness.days[date]?.physical?.steps).filter(Number.isFinite)
  const weightTrend = currentWeights.length >= 4 && previousWeights.length >= 4
    ? round(mean(currentWeights) - mean(previousWeights), 2) : null
  return { dates, daily, completeDays: daily.filter(day => day.loggedComplete).length,
    coveredDays: covered.length, expectedDays: dates.length, averages: {
      kcal: average('kcal'), protein: average('protein'), carbs: average('carbs'), fat: average('fat'), fiber: average('fiber'),
    }, plan: { completed: done.length, total: planned.length, percent: planned.length ? round(done.length / planned.length * 100) : null },
    waistChange: first != null && last != null && daily.filter(day => day.physical?.waistCm != null).length >= 2 ? round(last - first, 1) : null,
    steps: { days: stepDays.length, average: stepDays.length ? round(mean(stepDays.map(day => day.physical.steps))) : null },
    activity: { days: activityDays.length, minutes: activityDays.reduce((sum, day) => sum + day.physical.activityMinutes, 0) },
    weightTrend, weightSamples: { current: currentWeights.length, previous: previousWeights.length },
    activityChange: activityDays.length >= 3 && previousActivity.length >= 3
      ? activityDays.reduce((sum, day) => sum + day.physical.activityMinutes, 0) - previousActivity.reduce((sum, n) => sum + n, 0) : null,
    stepChange: stepDays.length >= 3 && previousSteps.length >= 3 ? round(mean(stepDays.map(day => day.physical.steps)) - mean(previousSteps)) : null,
    training: { plannedDays: plannedTraining.length, completedDays: trainingDays.length },
  }
}

// Conservative product heuristic. Self-reported intake and weight are not a measured TDEE.
export async function calibrationReview(end, goal, baseline, plan, eaten, wellness, options = {}) {
  const windowDays = options.windowDays || CALIBRATION_DAYS
  const minCovered = options.minCovered || Math.ceil(windowDays * .85)
  const dates = Array.from({ length: windowDays }, (_, i) => shiftPlanDate(end, i - windowDays + 1))
  const reports = await Promise.all(Array.from({ length: Math.ceil(windowDays / 7) }, (_, i) =>
    weeklyHealthReport(dates[Math.min(windowDays - 1, i * 7 + 6)], plan, eaten, wellness)))
  const all = reports.flatMap(r => r.daily).filter((day, i, array) => dates.includes(day.date) && array.findIndex(x => x.date === day.date) === i)
  const covered = all.filter(day => day.covered)
  const firstWeights = dates.slice(0, 7).map(date => wellness.days[date]?.physical?.weight).filter(Number.isFinite)
  const lastWeights = dates.slice(-7).map(date => wellness.days[date]?.physical?.weight).filter(Number.isFinite)
  const missing = []
  if (end > todayDate()) missing.push('只能评估已经过去的日期')
  if (covered.length < minCovered) missing.push(`完整且可核算的饮食日 ${covered.length}/${minCovered}`)
  if (firstWeights.length < 4 || lastWeights.length < 4) missing.push(`窗口首周和末周各需至少 4 次体重记录（现为 ${firstWeights.length}、${lastWeights.length}）`)
  if (baseline?.status !== 'READY') missing.push('先补全成人身体档案与初始能量预算')
  const firstActivity = reports[0]?.activity?.minutes || 0
  const lastActivity = reports.at(-1)?.activity?.minutes || 0
  if ((reports[0]?.activity?.days || 0) < 3 || (reports.at(-1)?.activity?.days || 0) < 3)
    missing.push('首周和末周各需至少 3 天活动记录')
  if (Math.abs(lastActivity - firstActivity) > 150) missing.push('首周与末周活动时长差异较大，先稳定记录')
  if (goal === 'FITNESS' && (reports[0]?.training?.plannedDays || 0) < 3)
    missing.push('增肌评估前请先记录训练安排和实际执行')
  const weightChange = firstWeights.length >= 4 && lastWeights.length >= 4 ? round(mean(lastWeights) - mean(firstWeights), 2) : null
  const intake = covered.length ? round(mean(covered.map(day => day.nutrition.kcal))) : null
  if (baseline?.status === 'READY' && intake != null &&
    (intake < baseline.targetKcal * .7 || intake > baseline.targetKcal * 1.4))
    missing.push('记录摄入与目标差距过大，请先核对漏记、份量或目标是否仍适用')
  if (missing.length) return { ready: false, windowDays, coveredDays: covered.length, missing, weightChange, averageIntakeKcal: intake }
  // We deliberately do not infer a "true TDEE" from a kcal-to-weight conversion.
  const weeklyChange = weightChange / (windowDays / 7)
  let deltaKcal = 0
  let reason = ''
  if (goal === 'WEIGHT' && weeklyChange > -0.1) { deltaKcal = -100; reason = '连续数周体重周均下降较少，可先讨论小幅调整摄入或活动。' }
  else if (goal === 'FITNESS' && weeklyChange < 0.05) { deltaKcal = 100; reason = '连续数周体重周均增长较少，可先检查训练与蛋白质，再考虑小幅增加摄入。' }
  else if (goal === 'MAINTAIN' && Math.abs(weeklyChange) > 0.25) { deltaKcal = weeklyChange > 0 ? -100 : 100; reason = '连续数周体重周均有变化，可回顾饮食和活动。' }
  else reason = '目前趋势没有支持调整热量目标的充分理由。'
  if (goal === 'BALANCE' || goal === 'RECOVERY') { deltaKcal = 0; reason = '该目标优先观察饮食结构与身体状态，不自动提出热量改动。' }
  const limit = Math.min(100, Math.round(baseline.targetKcal * .05))
  deltaKcal = Math.max(-limit, Math.min(limit, deltaKcal))
  return { ready: true, windowDays, coveredDays: covered.length, averageIntakeKcal: intake,
    weightChange, weeklyChange: round(weeklyChange, 2), beforeKcal: baseline.targetKcal,
    afterKcal: baseline.targetKcal + deltaKcal, deltaKcal, reason,
    caveat: '摄入与体重均为自报数据，无法据此测得真实 TDEE；建议仅供本人复核。' }
}

export function selfReportedTrend(wellness, end = todayDate()) {
  const days = trendSeries(wellness, end, 28)
  const first = days.slice(0, 7).map(day => day.weight).filter(Number.isFinite)
  const last = days.slice(-7).map(day => day.weight).filter(Number.isFinite)
  const complete = days.filter(day => wellness.days[day.date]?.foodLogComplete).length
  const stepDays = days.filter(day => day.steps != null)
  const trainingDays = days.filter(day => day.trainingCompleted).length
  const weight = first.length >= 4 && last.length >= 4
    ? `首末周平均体重 ${round(mean(first), 2)}→${round(mean(last), 2)}kg（各 ${first.length}/${last.length} 次）`
    : `首末周体重记录不足（${first.length}/${last.length} 次，各需 4 次）`
  const steps = stepDays.length ? `已记录 ${stepDays.length} 天步数，记录日平均 ${round(mean(stepDays.map(day => day.steps)))} 步` : '未记录步数'
  return `本机自报近28天：${weight}；确认完整饮食记录 ${complete}/28 天（营养覆盖未核验）；${steps}；确认完成训练 ${trainingDays} 天。不得据此推算真实TDEE或直接改目标。`
}
