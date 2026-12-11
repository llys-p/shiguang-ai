import { isPlanDate, planMeals, shiftPlanDate, todayDate } from './meal-plan'

import { roleStorageKey } from './roles'
const storageKey = () => roleStorageKey('wellness')

export const foodGroups = [
  { id: 'STAPLE', label: '主食' },
  { id: 'VEGETABLE', label: '蔬菜' },
  { id: 'FRUIT', label: '水果' },
  { id: 'PROTEIN', label: '蛋白质类' },
  { id: 'DAIRY', label: '奶类' },
  { id: 'OTHER', label: '其他' },
]

export const diaryMeals = [...planMeals, { id: 'snack', label: '加餐' }]

export const wellnessGoals = [
  { id: 'BALANCE', label: '健康饮食' },
  { id: 'FITNESS', label: '增肌' },
  { id: 'WEIGHT', label: '减脂' },
  { id: 'MAINTAIN', label: '维持体重' },
  { id: 'RECOVERY', label: '病后护理' },
]

export const wellnessConditions = [
  { id: 'UNRECORDED', label: '未记录' },
  { id: 'USUAL', label: '和平时一样' },
  { id: 'TIRED', label: '感到疲劳' },
  { id: 'RESTRICTED', label: '活动受限' },
]
export const trainingKinds = [
  { id: 'UNRECORDED', label: '未安排' },
  { id: 'REST', label: '休息日' },
  { id: 'STRENGTH', label: '力量训练' },
  { id: 'CARDIO', label: '有氧训练' },
  { id: 'MIXED', label: '综合训练' },
]

const includesId = (options, id) => options.some((option) => option.id === id)
const isDiaryDate = (date) => isPlanDate(date) && date <= todayDate()
const validGrams = (value) =>
  Number.isInteger(value) && value >= 1 && value <= 5000
const validActivity = (value) =>
  Number.isInteger(value) && value >= 0 && value <= 1440
const validWeight = (value) => Number.isFinite(value) && value > 0
const optionalRange = (value, min, max) => value === undefined || value === null ||
  Number.isFinite(value) && value >= min && value <= max

export function emptyPhysicalRecord() {
  return {
    weight: null,
    activityMinutes: null,
    activityKcal: null,
    waistCm: null,
    bodyFatPercent: null,
    steps: null,
    strengthSets: null,
    trainingPerformance: '',
    trainingCompleted: false,
    trainingKind: 'UNRECORDED',
    condition: 'UNRECORDED',
    notes: '',
  }
}

export function foodGroupTotals(entries) {
  const totals = Object.fromEntries(foodGroups.map(({ id }) => [id, 0]))
  for (const { group, grams } of entries) totals[group] += grams
  return totals
}

function validFood(entry) {
  return (
    typeof entry?.key === 'string' &&
    !!entry.key &&
    includesId(diaryMeals, entry.meal) &&
    includesId(foodGroups, entry.group) &&
    typeof entry.name === 'string' &&
    !!entry.name.trim() &&
    entry.name.length <= 80 &&
    validGrams(entry.grams)
  )
}

function validPhysical(record) {
  return (
    !!record &&
    includesId(wellnessConditions, record.condition) &&
    (record.weight === null || validWeight(record.weight)) &&
    (record.activityMinutes === null ||
      validActivity(record.activityMinutes)) &&
    (record.activityKcal === undefined || record.activityKcal === null ||
      Number.isInteger(record.activityKcal) && record.activityKcal >= 0 && record.activityKcal <= 10000) &&
    (record.trainingKind === undefined || includesId(trainingKinds, record.trainingKind)) &&
    optionalRange(record.waistCm, 30, 250) &&
    optionalRange(record.bodyFatPercent, 1, 75) &&
    optionalRange(record.steps, 0, 100000) && (record.steps == null || Number.isInteger(record.steps)) &&
    optionalRange(record.strengthSets, 0, 200) && (record.strengthSets == null || Number.isInteger(record.strengthSets)) &&
    (record.trainingPerformance === undefined || typeof record.trainingPerformance === 'string' && record.trainingPerformance.length <= 200) &&
    (record.trainingCompleted === undefined || typeof record.trainingCompleted === 'boolean') &&
    typeof record.notes === 'string' &&
    record.notes.length <= 500
  )
}

function validDay(date, day) {
  return (
    isPlanDate(date) &&
    Array.isArray(day?.foods) &&
    day.foods.every(validFood) &&
    new Set(day.foods.map(({ key }) => key)).size === day.foods.length &&
    Object.values(foodGroupTotals(day.foods)).every(
      (grams) => grams <= 50000,
    ) &&
    (day.physical === null || validPhysical(day.physical))
    && (day.foodLogComplete === undefined || typeof day.foodLogComplete === 'boolean')
  )
}

export function readWellness() {
  let data
  try {
    data = uni.getStorageSync(storageKey())
  } catch {
    throw new Error('无法读取本机的个人记录，请稍后重试。')
  }
  if (data === '' || data == null) return { goal: null, days: {} }
  if (
    (data.goal === null || includesId(wellnessGoals, data.goal)) &&
    data.days &&
    typeof data.days === 'object' &&
    !Array.isArray(data.days) &&
    Object.entries(data.days).every(([date, day]) => validDay(date, day))
  )
    return data
  throw new Error('本机的个人记录无法读取。')
}

function persist(data) {
  try {
    uni.setStorageSync(storageKey(), data)
  } catch {
    throw new Error('未能保存个人记录，请检查本机剩余空间后重试。')
  }
  return data
}

function requireDiaryDate(date) {
  if (!isDiaryDate(date)) throw new Error('请选择今天或更早的日期。')
}

export function saveWellnessGoal(goal) {
  if (!includesId(wellnessGoals, goal)) throw new Error('请选择一个目标。')
  return persist({ ...readWellness(), goal })
}

function updateDay(date, update) {
  requireDiaryDate(date)
  const data = readWellness()
  const day = update(data.days[date] || { foods: [], physical: null })
  if (day.foods.length || day.physical || day.foodLogComplete) data.days[date] = day
  else delete data.days[date]
  return persist(data)
}

export function addDiaryFood(date, { meal, group, name, grams }) {
  const trimmedName = name.trim()
  if (!trimmedName || trimmedName.length > 80)
    throw new Error('请输入食物名称，最多 80 个字。')
  if (!includesId(diaryMeals, meal)) throw new Error('请选择餐次。')
  if (!includesId(foodGroups, group)) throw new Error('请选择食物类别。')
  const amount = Number(grams)
  if (!/^\d+$/.test(String(grams).trim()) || !validGrams(amount)) {
    throw new Error('克数请输入 1 至 5000 的整数。')
  }

  return updateDay(date, (day) => {
    if (foodGroupTotals(day.foods)[group] + amount > 50000) {
      throw new Error('当天同一类别的总量最多为 50000 克。')
    }
    const baseKey =
      Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
    let key = baseKey
    let suffix = 1
    while (day.foods.some((entry) => entry.key === key))
      key = baseKey + '-' + suffix++
    return {
      ...day,
      foods: [
        ...day.foods,
        { key, meal, group, name: trimmedName, grams: amount },
      ],
    }
  })
}

export function deleteDiaryFood(date, key) {
  return updateDay(date, (day) => ({
    ...day,
    foods: day.foods.filter((entry) => entry.key !== key),
  }))
}

export function setFoodLogComplete(date, complete) {
  if (typeof complete !== 'boolean') throw new Error('请选择是否已完整记录当日饮食。')
  return updateDay(date, day => ({ ...day, foodLogComplete: complete }))
}

function optionalInput(value, min, max, integer, label) {
  const input = String(value ?? '').trim()
  if (!input) return null
  const result = Number(input)
  if (!/^\d+(?:\.\d+)?$/.test(input) || !optionalRange(result, min, max) || integer && !Number.isInteger(result))
    throw new Error(`${label}请输入 ${min} 至 ${max} 的${integer ? '整数' : '数字'}。`)
  return result
}

export function savePhysicalRecord(
  date,
  { weight, waistCm = '', bodyFatPercent = '', steps = '', activityMinutes, activityKcal = '', strengthSets = '', trainingPerformance = '', trainingCompleted = false, trainingKind = 'UNRECORDED', condition, notes },
) {
  const weightInput = weight.trim()
  const activityInput = activityMinutes.trim()
  const kcalInput = String(activityKcal ?? '').trim()
  const weightValue = weightInput === '' ? null : Number(weightInput)
  const activityValue = activityInput === '' ? null : Number(activityInput)
  const kcalValue = kcalInput === '' ? null : Number(kcalInput)
  if (
    weightInput &&
    (!/^\d+(?:\.\d+)?$/.test(weightInput) || !validWeight(weightValue))
  ) {
    throw new Error('体重请输入大于 0 的数字，可填写小数。')
  }
  if (
    activityInput &&
    (!/^\d+$/.test(activityInput) || !validActivity(activityValue))
  ) {
    throw new Error('活动时长请输入 0 至 1440 的整数。')
  }
  if (kcalInput && (!/^\d+$/.test(kcalInput) || kcalValue > 10000))
    throw new Error('运动消耗请输入 0 至 10000 的整数千卡。')
  const physical = {
    weight: weightValue,
    waistCm: optionalInput(waistCm, 30, 250, false, '腰围'),
    bodyFatPercent: optionalInput(bodyFatPercent, 1, 75, false, '体脂率'),
    steps: optionalInput(steps, 0, 100000, true, '步数'),
    strengthSets: optionalInput(strengthSets, 0, 200, true, '力量训练组数'),
    trainingPerformance: String(trainingPerformance ?? '').trim(),
    trainingCompleted: !['UNRECORDED', 'REST'].includes(trainingKind) && Boolean(trainingCompleted),
    activityMinutes: activityValue,
    activityKcal: kcalValue,
    trainingKind,
    condition,
    notes: notes.trim(),
  }
  if (!validPhysical(physical))
    throw new Error('请选择有效的身体状态，备注最多 500 个字。')
  if (
    weightValue === null &&
    physical.waistCm === null && physical.bodyFatPercent === null && physical.steps === null &&
    physical.strengthSets === null && !physical.trainingPerformance && !physical.trainingCompleted &&
    activityValue === null &&
    kcalValue === null &&
    trainingKind === 'UNRECORDED' &&
    condition === 'UNRECORDED' &&
    !physical.notes
  ) {
    return clearPhysicalRecord(date)
  }
  return updateDay(date, (day) => ({ ...day, physical }))
}

export function clearPhysicalRecord(date) {
  return updateDay(date, (day) => ({ ...day, physical: null }))
}

export function wellnessAdviceInput(data, date) {
  const { condition, activityMinutes } =
    data.days[date]?.physical || emptyPhysicalRecord()
  return {
    goal: data.goal,
    condition,
    activityMinutes,
    todayGrams: foodGroupTotals(data.days[date]?.foods || []),
    priorDays: Array.from({ length: 6 }, (_, index) => {
      const priorDate = shiftPlanDate(date, index - 6)
      return foodGroupTotals(data.days[priorDate]?.foods || [])
    }),
  }
}
