import { roleStorageKey } from './roles'
const storageKey = () => roleStorageKey('bodyProfile')
const activities = { light: [1.40, 1.69], moderate: [1.70, 1.99], vigorous: [2.00, 2.40] }
const sexes = ['undisclosed', 'male', 'female']
const specialCases = ['none', 'pregnant', 'nursing', 'care', 'other']
const empty = () => ({ age: null, heightCm: null, weightKg: null, formulaSex: 'undisclosed', activity: 'light', activityLevel: null, activityPending: true, special: null, targetWeightKg: null, bodyFatPercent: null, waistCm: null, sedentary: null, averageSteps: null, dailyMovement: null, workoutsPerWeek: null, workoutMinutes: null, workoutType: null, workoutIntensity: null, strengthTraining: null, updatedAt: null })

function valid(body) {
  return body && (body.age === null || Number.isInteger(body.age) && body.age >= 1 && body.age <= 120) &&
    (body.heightCm === null || Number.isFinite(body.heightCm) && body.heightCm >= 80 && body.heightCm <= 250) &&
    (body.weightKg === null || Number.isFinite(body.weightKg) && body.weightKg >= 15 && body.weightKg <= 350) &&
    sexes.includes(body.formulaSex) && Object.prototype.hasOwnProperty.call(activities, body.activity) &&
    (body.special == null || specialCases.includes(body.special))
}

export function readBodyProfile() {
  let saved
  try { saved = uni.getStorageSync(storageKey()) }
  catch { throw new Error('无法读取身体基础资料。') }
  if (saved === '' || saved == null) return empty()
  if (!valid(saved)) throw new Error('身体基础资料无法读取。')
  // Older records did not persist the screening answer. Keep them readable, but
  // preserve the unanswered state so it cannot silently become "none".
  return { ...empty(), ...saved, activityPending: saved.activityPending ?? false, special: saved.special ?? null }
}

function optionalNumber(value, integer, min, max, label) {
  const text = String(value ?? '').trim()
  if (!text) return null
  if (!/^\d+(?:\.\d+)?$/.test(text)) throw new Error(label + '请输入数字。')
  const number = Number(text)
  if (!Number.isFinite(number) || (integer && !Number.isInteger(number)) || number < min || number > max)
    throw new Error(label + `请输入 ${min} 至 ${max} 的数字。`)
  return number
}

export function normalizeBodyProfile(input) {
  const next = {
    age: optionalNumber(input.age, true, 1, 120, '年龄'),
    heightCm: optionalNumber(input.heightCm, false, 80, 250, '身高'),
    weightKg: optionalNumber(input.weightKg, false, 15, 350, '体重'),
    formulaSex: input.formulaSex,
    activity: input.activity,
    activityPending: input.activityPending === true && !input.activityLevel,
    activityLevel: input.activityLevel || null,
    special: input.special,
    targetWeightKg: optionalNumber(input.targetWeightKg, false, 15, 350, '目标体重'),
    bodyFatPercent: optionalNumber(input.bodyFatPercent, false, 1, 75, '体脂率'),
    waistCm: optionalNumber(input.waistCm, false, 30, 250, '腰围'),
    sedentary: input.sedentary === null || input.sedentary === '' || input.sedentary === undefined ? null : Boolean(input.sedentary),
    averageSteps: optionalNumber(input.averageSteps, true, 0, 100000, '日均步数'),
    dailyMovement: input.dailyMovement || null,
    workoutsPerWeek: optionalNumber(input.workoutsPerWeek, true, 0, 14, '每周运动次数'),
    workoutMinutes: optionalNumber(input.workoutMinutes, true, 0, 600, '每次运动时长'),
    workoutType: input.workoutType || null,
    workoutIntensity: input.workoutIntensity || null,
    strengthTraining: Boolean(input.strengthTraining),
    updatedAt: new Date().toISOString(),
  }
  if (!valid(next)) throw new Error('请选择有效的公式参数和活动情况。')
  return next
}

export function saveBodyProfile(input) {
  const next = normalizeBodyProfile(input)
  try { uni.setStorageSync(storageKey(), next) }
  catch { throw new Error('身体基础资料未能保存，请检查设备空间。') }
  return next
}

export function latestWeight(body, wellness, date) {
  const logged = Object.entries(wellness.days || {})
    .filter(([day, record]) => day <= date && record.physical?.weight != null)
    .sort((a, b) => b[0].localeCompare(a[0]))[0]
  return logged ? { weightKg: logged[1].physical.weight, date: logged[0] }
    : body.weightKg != null ? { weightKg: body.weightKg, date: '' } : null
}

// All energy calculations run on the backend; legacy clients must not show PAL×REE as TDEE.
