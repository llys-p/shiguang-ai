import { api, getProfile, saveProfile } from './kitchen'
import { readRoles, createRole, switchRole, deleteRole } from './roles'
import { saveBodyProfile } from './body-profile'
import { todayDate, shiftPlanDate, savePlanEntry } from './meal-plan'
import { addDiaryFood, setFoodLogComplete, savePhysicalRecord, saveWellnessGoal } from './wellness'
import { recordEaten } from './progress'

export const DEMO_ROLE_NAME = '演示记录'

/** Explicit, repeatable sample in a separate local role. Never touches the active person's records. */
export async function openDemoData() {
  const existing = readRoles().items.find(role => role.name === DEMO_ROLE_NAME)
  if (existing) { switchRole(existing.id); return { created: false, role: existing } }
  const previous = readRoles().activeId
  const recipe = await api('/recipes/1?servings=2')
  const role = createRole({ name: DEMO_ROLE_NAME, avatar: '📊' })
  try {
    saveProfile({ ...getProfile(), servings: 2 })
    saveBodyProfile({ age: '29', heightCm: '168', weightKg: '72', formulaSex: 'female',
      activity: 'light', activityLevel: 'light', special: 'none', workoutsPerWeek: '3',
      workoutMinutes: '40', workoutType: 'STRENGTH', targetWeightKg: '68' })
    saveWellnessGoal('WEIGHT')
    for (let index = 14; index >= 0; index--) {
      const date = shiftPlanDate(todayDate(), -index)
      const day = 14 - index
      const training = day % 3 === 0
      savePhysicalRecord(date, { weight: (72 - day * 0.035).toFixed(1),
        waistCm: (82 - day * 0.035).toFixed(1), steps: String(6200 + day * 125),
        activityMinutes: training ? '40' : '20', trainingKind: training ? 'STRENGTH' : 'REST',
        trainingCompleted: training, condition: 'USUAL', notes: '演示数据' })
      for (const food of [
        { meal: 'breakfast', group: 'DAIRY', name: '牛奶', grams: 300 },
        { meal: 'breakfast', group: 'STAPLE', name: '燕麦', grams: 85 },
        { meal: 'lunch', group: 'STAPLE', name: '大米', grams: 120 },
        { meal: 'lunch', group: 'PROTEIN', name: '豆腐', grams: 220 },
        { meal: 'lunch', group: 'VEGETABLE', name: '番茄', grams: 180 },
      ]) addDiaryFood(date, food)
      if (day % 2 === 0) {
        const { entry } = savePlanEntry({ date, meal: 'dinner', detail: recipe })
        if (day % 4 !== 0) recordEaten(entry, 1)
      } else {
        addDiaryFood(date, { meal: 'dinner', group: 'PROTEIN', name: '鸡蛋', grams: 150 })
        addDiaryFood(date, { meal: 'dinner', group: 'VEGETABLE', name: '胡萝卜', grams: 160 })
      }
      setFoodLogComplete(date, day % 2 !== 0 || day % 4 !== 0)
    }
    return { created: true, role }
  } catch (error) {
    switchRole(previous)
    deleteRole(role.id)
    throw error
  }
}
