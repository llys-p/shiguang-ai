import { api, getProfile, saveProfile } from './kitchen'
import { readRoles, createRole, switchRole, deleteRole, roleStorageKey } from './roles'
import { saveBodyProfile } from './body-profile'
import { todayDate, shiftPlanDate, planNutritionFood, savePlanEntry } from './meal-plan'
import { addDiaryFood, setFoodLogComplete, savePhysicalRecord, saveWellnessGoal } from './wellness'
import { recordMeal, rateRecipe } from './progress'
import { addMemory } from './ai-memory'

export const DEMO_ROLE_NAME = '演示记录'
const marker = 'sampleHistory'
const original = [
  [29, 1, 24, 8, 5], [32, 9, 22, 25, 30], [29, 8, 2, 1, 20],
  [32, 30, 31, 9, 11], [29, 1, 5, 8, 24], [32, 18, 28, 25, 20],
  [29, 8, 11, 30, 2], [32, 1, 24, 9, 28], [29, 9, 5, 25, 30],
  [32, 8, 22, 1, 20], [29, 30, 31, 8, 5], [32, 1, 24, 9, 11],
  [29, 25, 20, 8, 28], [32, 9, 22, 1, 5], [29, 8, 2],
]
// Alternate fully mapped days with ordinary recipes that have missing nutrient references.
const mapped = [[29,8,2,9,31],[34,9,21,8,27],[29,9,31,8,14]]
const menus = original.map((menu,i)=>i<14 && ![0,3,5,7,10].includes(i) ? mapped[i%3] : menu)
const weight = [72,72.2,71.9,72,71.8,72.1,71.9,71.7,71.8,71.9,71.6,71.8,71.5,71.7,71.6]
const steps = [7180,8660,6400,9280,7310,10340,5620,7590,9170,6700,8100,8350,11040,6130,7440]
const strength = new Set([0,2,4,7,9,11,14])

// Only reopen roles we created. Older samples and same-name personal profiles stay intact.
export async function openDemoData() {
  const { activeId: previous, items } = readRoles()
  const existing = items.find(r=>uni.getStorageSync(roleStorageKey(marker,r.id)) === 'v3')
  const prior = items.find(r=>uni.getStorageSync(roleStorageKey(marker,r.id)) === 'v2')
  if (existing) { switchRole(existing.id); return {created:false,role:existing} }
  const recipes = new Map()
  const ids = [...new Set(menus.flat())]
  for (let i=0;i<ids.length;i+=4) {
    await Promise.all(ids.slice(i,i+4).map(async id=>{
      recipes.set(id,await api('/recipes/'+id+'?servings=2'))
    }))
  }
  if (readRoles().activeId !== previous) throw new Error('角色已变更，请重新打开演示')
  if (prior) {
    upgradeSample(prior.id,recipes)
    switchRole(prior.id)
    return {created:false,role:prior}
  }
  let name=DEMO_ROLE_NAME
  for (let n=2;items.some(r=>r.name===name);n++) name='演示记录 '+n
  const role = createRole({name, avatar:'📊'})
  try {
    saveProfile({...getProfile(),servings:2,tools:[1,2,3,4,5],likes:[1,4,17],dislikes:[37],flavors:['酸辣','鲜香'],
      diningStyle:'在家做饭',cookingLevel:'家常菜拿手',budgetPreference:'economy'})
    saveBodyProfile({age:'29',heightCm:'168',weightKg:'71.6',formulaSex:'female',activity:'light',
      activityLevel:'LOW_ACTIVE',special:'none',workoutsPerWeek:'3',workoutMinutes:'40',
      workoutType:'STRENGTH',targetWeightKg:'68',bodyFatPercent:'29.3',waistCm:'81.4',
      averageSteps:Math.round(steps.reduce((a,b)=>a+b)/steps.length),sedentary:true,
      dailyMovement:'MEDIUM',workoutIntensity:'MEDIUM',strengthTraining:true})
    saveWellnessGoal('WEIGHT')
    const today=todayDate(), eaten=[]
    menus.forEach((menu,i)=>{
      const date=shiftPlanDate(today,i-14), lift=strength.has(i), walk=i===5 || i===12
      savePhysicalRecord(date,{weight:String(weight[i]),waistCm:(82-i*0.04).toFixed(1),
        bodyFatPercent:(29.6-i*0.02).toFixed(1),steps:steps[i],
        activityMinutes:String(lift?40:walk?35:0),trainingKind:lift?'STRENGTH':walk?'CARDIO':'REST',
        strengthSets:lift?(i<7?9:12):null,trainingCompleted:lift || walk,
        trainingPerformance:lift?(i<7?'深蹲、划船、推举各 3 组':'深蹲、划船、推举各 4 组'):walk?'户外快走 35 分钟':'',
        condition:'USUAL',notes:'演示数据 · 虚构样例'})
      menu.forEach((id,j)=>{
        const meal=j===0?'breakfast':j<=2?'lunch':'dinner'
        const {entry}=savePlanEntry({date,meal,detail:recipes.get(id)})
        if (!(i===3 && j>=3)) eaten.push({entry,servings:1})
      })
      for (const [meal,start] of [['lunch',1],['dinner',3]]) {
        if (menu[start] && menu[start]!==9 && !(i===3 && start===3))
          addDiaryFood(date,{meal,group:'STAPLE',name:'大米',grams:meal==='lunch'?100:85})
      }
      if (menu!==original[i]) addDiaryFood(date,{meal:'snack',group:'DAIRY',name:'牛奶',grams:250})
      else if (i<14) addDiaryFood(date,{meal:'snack',group:'FRUIT',name:i%2?'苹果':'橙子',grams:150})
      setFoodLogComplete(date,i!==3 && i!==14)
    })
    recordMeal(eaten)
    for (const id of [1,8,30,2,18]) rateRecipe(id,id===18?'dislike':'like',recipes.get(id))
    for (const content of ['喜欢酸辣和鲜香，常吃番茄、虾仁和豆腐。','不太喜欢肥肉，少推荐油腻的菜。','工作日晚餐偏爱半小时内能完成的家常菜，喜欢配一碗清汤。'])
      addMemory({type:'PREFERENCE',content})
    uni.setStorageSync(roleStorageKey(marker,role.id),'v3')
    return {created:true,role}
  } catch (error) {
    switchRole(previous)
    deleteRole(role.id)
    throw error
  }
}

// Update only untouched generated meals, never the active person's health profile.
function upgradeSample(id,recipes) {
  const key = base=>roleStorageKey(base,id)
  const keys = ['wellness','mealPlan','actualMeals'].map(key)
  const saved = keys.map(k=>uni.getStorageSync(k))
  const [wellness,plan,actual] = JSON.parse(JSON.stringify(saved))
  const dates = Object.keys(wellness.days).filter(d=>wellness.days[d].physical?.notes==='演示数据 · 虚构样例').sort()
  if (dates.length!==15) return
  dates.forEach((date,i)=>{
    if (menus[i]===original[i]) return
    const day=wellness.days[date], rows=plan.filter(r=>r.date===date)
    const logged=rows.map(r=>actual.find(a=>a.key===r.key))
    if (rows.length!==5 || rows.some((r,j)=>r.serverId || r.detail.dish.id!==original[i][j] || logged[j]?.servings!==1)) return
    const snack=day.foods.find(f=>f.meal==='snack' && f.name===(i%2?'苹果':'橙子') && f.grams===150)
    if (!snack || !day.foodLogComplete) return
    Object.assign(snack,{name:'牛奶',group:'DAIRY',grams:250})
    rows.forEach((row,j)=>{
      const detail=recipes.get(menus[i][j])
      row.detail=detail
      Object.assign(logged[j],{dishId:detail.dish.id,title:detail.dish.title,
        ingredients:detail.ingredients.map(({id,name})=>({id,name})),nutritionFood:planNutritionFood(detail,1)})
    })
  })
  try {
    ;[wellness,plan,actual].forEach((v,i)=>uni.setStorageSync(keys[i],v))
    uni.setStorageSync(key(marker),'v3')
  } catch (error) {
    saved.forEach((v,i)=>uni.setStorageSync(keys[i],v))
    throw error
  }
}
