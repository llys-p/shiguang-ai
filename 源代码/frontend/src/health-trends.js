import { shiftPlanDate, todayDate } from './meal-plan'
import { actualFoods, nutritionSummary } from './energy'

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
