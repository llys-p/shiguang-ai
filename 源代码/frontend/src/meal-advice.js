import { readWellness } from './wellness'
import { getProfile } from './kitchen'
import { readHousehold } from './household'
import { getPlanEntries, planMeals, shiftPlanDate, todayDate } from './meal-plan'
import { readActualMeals, readLeftovers, readRecipeFeedback } from './progress'
import { roleStorageKey } from './roles'
import { recipeIngredientGroup } from './ingredient-groups'

export function tasteProfile(profile = getProfile(), date = todayDate()) {
  const ratings = readRecipeFeedback()
  const plans = getPlanEntries()
  const since = shiftPlanDate(date,-29), recent = shiftPlanDate(date,-6)
  const eaten = readActualMeals().filter(row=>row.date >= since && row.date <= date && !row.leftoverKey)
  const byId = new Map(plans.map(row=>[row.detail.dish.id,row.detail]))
  const scores = new Map(), names = new Map(), days = new Map()
  const disliked = new Set(ratings.filter(r=>r.rating==='dislike').map(r=>r.dishId))
  const blocked = new Set([...profile.avoid,...profile.dislikes])
  const learning = !uni.getStorageSync(roleStorageKey('tastePaused'))
  function signals(items,weight,day) {
    const seen = new Set()
    for (const item of items || []) {
      const id = item.id
      if (!Number.isInteger(id) || id<=0 || seen.has(id) || recipeIngredientGroup(item)!=='main') continue
      seen.add(id)
      if (item.name) names.set(id,item.name)
      if (item.name && profile.dislikedNames?.includes(item.name)) blocked.add(id)
      if (day) {
        if (!days.has(id)) days.set(id,new Set())
        if (days.get(id).has(day)) continue
        days.get(id).add(day)
      }
      scores.set(id,(scores.get(id)||0)+weight)
    }
  }
  const liked=[], avoided=[], counts=new Map()
  for (const r of ratings) {
    if (r.rating==='neutral') continue
    const detail = byId.get(r.dishId)
    const title = r.title || detail?.dish.title || eaten.find(e=>e.dishId===r.dishId)?.title
    if (title) (r.rating==='like'?liked:avoided).push(title)
    signals(r.ingredients || detail?.ingredients,r.rating==='like'?4:-3)
  }
  const byKey = new Map(plans.map(row=>[row.key,row.detail]))
  if (learning) for (const row of eaten) {
    if (disliked.has(row.dishId)) continue
    const detail = byKey.get(row.key)
    signals(row.ingredients || detail?.ingredients || row.nutritionFood?.ingredients,row.date>=recent ? 1 : 0.5,row.date)
    if (!counts.has(row.title)) counts.set(row.title,new Set())
    counts.get(row.title).add(row.date)
  }
  if (learning) {
    const rejectedTitles = new Set(avoided)
    const known = new Map([...names].map(([id,name])=>[name,id]))
    for (const [day,value] of Object.entries(readWellness().days)) {
      if (day < since || day > date) continue
      for (const food of value.foods) {
        const title = food.name.trim()
        if (!title || rejectedTitles.has(title) || profile.dislikedNames?.includes(title)) continue
        if (!counts.has(title)) counts.set(title,new Set())
        counts.get(title).add(day)
        if (known.has(title)) signals([{id:known.get(title),name:title}],day>=recent ? 1 : 0.5,day)
      }
    }
  }
  const inferred = learning ? [...scores].filter(([id,score])=>score>=2 && !blocked.has(id) && !profile.likes.includes(id))
    .sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id])=>id) : []
  const frequent = [...counts].filter(([,set])=>set.size>=2).sort((a,b)=>b[1].size-a[1].size)
    .slice(0,3).map(([title,set])=>title+'（'+set.size+'天）')
  const notes = [liked.length && '喜欢：'+liked.slice(-4).join('、'), avoided.length && '不喜欢：'+avoided.slice(-4).join('、'),
    frequent.length && '近30天常吃：'+frequent.join('、')]
  const labels = inferred.map(id=>names.get(id)).filter(Boolean)
  if (labels.length) notes.push('可能爱吃：'+labels.join('、'))
  return {learning, notes:notes.filter(Boolean), disliked, inferred, likes:[...new Set([...profile.likes,...inferred])].slice(0,100)}
}

// A reservation uses the original recipe only as a nutrition snapshot.
// Even after plan deletion, actual meals still account for portions consumed.
export function remainder(row,plans,eaten) {
  const reserved = plans.filter(entry=>entry.leftoverKey===row.key && !eaten.some(r=>r.key===entry.key))
  const used = eaten.filter(entry=>entry.leftoverKey===row.key).reduce((sum,r)=>sum+r.servings,0)
  const available = row.amount-used-reserved.reduce((sum,r)=>sum+r.leftoverPortion,0)
  return {available:Math.max(0,Number(available.toFixed(4))),reserved,used}
}

export function leftoverOptions(date,meal) {
  const rows=readLeftovers()
  if (!rows.length) return []
  const today=todayDate(), hour=new Date().getHours()
  const household=readHousehold(), plans=getPlanEntries(), eaten=readActualMeals(), profile=getProfile()
  const blocked = new Set([...profile.avoid,...profile.dislikes])
  const rejected = new Set(readRecipeFeedback().filter(r=>r.rating==='dislike').map(r=>r.dishId))
  const rank = id=>planMeals.findIndex(m=>m.id===id)
  const completed = eaten.filter(r=>r.date===today).reduce((n,r)=>Math.max(n,rank(r.meal)+1),0)
  return rows.flatMap(row=>{
    const source=plans.find(entry=>entry.key===row.key)
    const detail=row.detail || source?.detail
    if (!Number.isFinite(row.amount) || row.amount<=0 || !detail?.ingredients?.length || !household.cooked.includes(row.key) || row.date<shiftPlanDate(today,-1) || row.date>today ||
        rejected.has(detail.dish.id) || detail.ingredients.some(i=>blocked.has(household.customLinks?.[i.id]?.id ?? i.id)
          || profile.dislikedNames?.includes(i.name))) return []
    const {available,reserved}=remainder(row,plans,eaten)
    if (!available || reserved.length || available>detail.servings) return []
    const after = source?.date===today ? rank(source.meal)+1 : 0
    const next = Math.max(after,completed,hour<10?0:hour<14?1:hour<21?2:3)
    const target = date || (next>=3 ? shiftPlanDate(today,1) : today)
    const slot = meal || planMeals[next%3].id
    if (target<today || target>shiftPlanDate(row.date,1) || (target===today && rank(slot)<after)
      || plans.some(p=>p.date===target && p.meal===slot && p.detail.dish.title===row.title)
      || eaten.some(r=>r.date===target && r.meal===slot)) return []
    return [{...row,detail,amount:available,target,slot,label:(target===today?'今天':'明天')+planMeals[rank(slot)].label}]
  })
}
