/* Recipe -> shopping bridge. Additional requests are private to the active role;
 * household stock remains shared. A cup/egg/pinch is never invented as grams. */
import { ingredientNameKey, isCustomIngredientId, pantryName, readHousehold, shoppingNeeds, usableStock } from './household'
import { roleStorageKey } from './roles'
import { getPlanEntries, planWeekDates, todayDate } from './meal-plan'

const bucketKey = () => roleStorageKey('kitchenShoppingV1')
const keyOf = (...parts) => JSON.stringify(parts)
const blank = () => ({version:1, items:[], done:[]})
const positive = n => Number.isFinite(n) && n > 0
const safeId = id => (Number.isSafeInteger(id) && id > 0) || isCustomIngredientId(id)
const text = value => String(value == null ? '' : value).trim()
const recipeId = detail => detail?.dish ? keyOf(detail.dish.id ?? '',text(detail.dish.title)) : ''
const validRow = row => row && typeof row.key === 'string' && typeof row.recipe === 'string'
  && safeId(row.id) && typeof row.name === 'string' && typeof row.amountText === 'string'
  && Number.isFinite(row.grams) && row.grams >= 0 && typeof row.weighed === 'boolean'

export function readKitchenShopping() {
  let value
  try { value = uni.getStorageSync(bucketKey()) } catch { throw new Error('未能读取菜谱采购清单。') }
  if (value == null || value === '') return blank()
  if (value.version !== 1 || !Array.isArray(value.items) || !value.items.every(validRow)
      || !Array.isArray(value.done) || !value.done.every(row => row && typeof row.key === 'string' && typeof row.day === 'string'))
    throw new Error('菜谱追加清单数据异常，原食材与计划不会被覆盖。')
  return { version:1, items:value.items.map(row => ({...row})), done:value.done.map(row => ({...row})) }
}
function persist(state) {
  try { uni.setStorageSync(bucketKey(), state) }
  catch { throw new Error('未能保存菜谱采购清单，请检查设备空间后重试。') }
  return state
}
function resolved(row, household) {
  if (!isCustomIngredientId(row.id)) return {id:row.id, name:row.name}
  const linked = household?.customLinks?.[row.id]
  if (linked?.id) return {id:linked.id, name:linked.name}
  const known = (household?.custom || []).find(x => x.id === row.id)
      || (household?.custom || []).find(x => ingredientNameKey(x.name) === ingredientNameKey(row.name))
  return known ? {id:known.id, name:known.name} : {id:row.id, name:row.name}
}
function editableGrams(row, grams) {
  if (!Number.isSafeInteger(grams) || grams < 1 || grams > 50000) return false
  if (isCustomIngredientId(row.id)) {
    try { pantryName(row.name) } catch { return false }
  }
  return true
}
function lines(detail) {
  const recipe = recipeId(detail)
  if (!recipe || !Array.isArray(detail?.ingredients)) return []
  const repeats = new Map(), result = []
  for (const item of detail.ingredients) {
    if (!safeId(item?.id) || !text(item.name)) continue
    const grams = Number(item.grams), amount = text(item.amountText)
    const weighed = item.measured !== false && editableGrams(item, grams)
    if (!weighed && !amount && !positive(grams)) continue // e.g. optional absent zero in a legacy recipe
    const n = repeats.get(item.id) || 0
    repeats.set(item.id,n+1)
    result.push({key:keyOf(recipe, item.id, n), recipe, id:item.id, name:text(item.name),
      grams:positive(grams) ? grams : 0, weighed, amountText:amount || (positive(grams) ? grams + ' 克' : '按教程用量')})
  }
  return result
}
function qtySignature(row) { return keyOf(row.key, row.weighed ? row.grams : row.amountText) }
function sumTargets(rows, entries, household) {
  const out=new Map(), planned=new Set()
  function count(row) {
    const id=resolved(row,household).id
    out.set(id, (out.get(id)||0)+row.grams)
  }
  for (const entry of entries) {
    if (entry.leftoverKey || (household.cooked||[]).includes(entry.key)) continue
    for (const row of lines(entry.detail)) if(row.weighed) { planned.add(qtySignature(row)); count(row) }
  }
  for (const row of rows) if(row.weighed && !planned.has(qtySignature(row))) count(row)
  return out
}
function currentWeekEntries() {
  const days=new Set(planWeekDates(todayDate()))
  return getPlanEntries().filter(entry=>days.has(entry.date))
}
// No requests or stock writes; this only persists the explicit checkout intent.
export function addKitchenShortages(detail, household = readHousehold(), weekEntries = currentWeekEntries()) {
  const incoming = lines(detail)
  if (!incoming.length) throw new Error('这道菜没有可加入的食材。')
  const saved = readKitchenShopping(), map = new Map(saved.items.map(row => [row.key,row]))
  const proposed = new Map(map)
  for (const row of incoming) proposed.set(row.key,row)
  const totals = sumTargets([...proposed.values()], weekEntries, household)
  let added=0,existing=0,covered=0,review=0,changed=false
  for (const row of incoming) {
    const id = resolved(row,household).id
    const stock = usableStock(household,id)
    if (row.weighed && (totals.get(id)||0) <= stock) { covered++; if(map.delete(row.key)) changed=true; continue }
    if (!row.weighed && stock > 0) review++
    const old = map.get(row.key)
    if (old && qtySignature(old) === qtySignature(row)) { existing++; continue }
    map.set(row.key,row); added++; changed=true
  }
  if (changed) persist({...saved,items:[...map.values()]})
  const message = added ? ('已加入采购清单：' + added + ' 项' + (review ? '，含按原单位核对的食材' : ''))
      : existing ? '这些缺料已在采购清单' : '现有库存已满足用量'
  return {added,existing,covered,review,message}
}

const distinct = list => [...new Set(list)]
function amountSummary(lines) {
  const groups = new Map()
  for (const item of lines) groups.set(item.amountText,(groups.get(item.amountText)||0)+1)
  return [...groups.entries()].map(([label,n])=> n>1 ? label+' × '+n : label).join(' + ')
}
/** Plan rows retain native ordering / actual stock ids. Separate unlike units, rather than adding them. */
export function kitchenShoppingRows(entries, household, state) {
  const saved=state || blank(), done=new Set(saved.done.map(x=>x.key))
  const measuredPlans=[], planQuantities=new Set(), unitRows=new Map(), unitPlanTokens=new Map(), nativeIds=new Set()
  function raw(row,manualKey,planToken,day) {
    const {id,name} = resolved(row,household), groupKey='unit:'+id
    const group=unitRows.get(groupKey) || {id:groupKey, ingredientId:id, name, unitOnly:true, stock:usableStock(household,id),
      parts:[], manualKeys:[], planTokens:[]}
    if (manualKey) group.manualKeys.push(manualKey)
    if (planToken) group.planTokens.push({key:planToken,day})
    group.parts.push(row); unitRows.set(groupKey,group)
    return group
  }
  for (const entry of entries || []) {
    if (!entry?.detail || entry.leftoverKey || (household.cooked||[]).includes(entry.key)) continue
    const weighed=[]
    for (const row of lines(entry.detail)) {
      const sig=qtySignature(row)
      if (row.weighed) {
        weighed.push(row); planQuantities.add(sig); nativeIds.add(resolved(row,household).id)
      } else {
        const token=keyOf(entry.key,sig)
        if (done.has(token)) continue
        const group=raw(row,null,token,entry.date)
        unitPlanTokens.set(sig,group)
      }
    }
    if (weighed.length) measuredPlans.push({...entry,detail:{ingredients:weighed}})
  }
  const manualById=new Map(), extra=[]
  for (const row of saved.items) {
    if (!validRow(row)) continue
    const sig=qtySignature(row)
    if (row.weighed) {
      const id=resolved(row,household).id
      const keys=manualById.get(id)||[];keys.push(row.key);manualById.set(id,keys)
      if (!planQuantities.has(sig)) extra.push(row)
    } else if (unitPlanTokens.has(sig)) {
      unitPlanTokens.get(sig).manualKeys.push(row.key)
    } else raw(row,row.key,null,null)
  }
  if (extra.length) measuredPlans.push({key:'',detail:{ingredients:extra}})
  const weighed=shoppingNeeds(measuredPlans,household).filter(row=>row.buy>0).map(row=>({
    ...row, unitOnly:false, fromPlan:nativeIds.has(row.id), manualKeys:manualById.get(row.id)||[], planTokens:[]
  }))
  const rawRows=[...unitRows.values()].map(({parts,...row})=>({...row, amountText:amountSummary(parts), manualKeys:distinct(row.manualKeys)}))
  return [...weighed,...rawRows]
}
/** For weighed items call this only after successful inventory entry. Raw-unit
 * acknowledgement intentionally does not call any inventory function. */
export function finishKitchenShopping(rows, household) {
  if (!Array.isArray(rows) || !rows.length) return readKitchenShopping()
  const state=readKitchenShopping(), remove=new Set(), newDone=new Map(state.done.map(x=>[x.key,x]))
  for (const row of rows) {
    if (!row.unitOnly && usableStock(household,row.id) < row.grams) continue
    for (const k of row.manualKeys||[]) remove.add(k)
    for (const token of row.planTokens||[]) newDone.set(token.key,token)
  }
  if (!remove.size && newDone.size===state.done.length) return state
  return persist({...state,items:state.items.filter(row=>!remove.has(row.key)),done:[...newDone.values()]})
}
export const kitchenShoppingLine = row => row.name+' '+(row.unitOnly ? row.amountText+(row.stock > 0 ? '（已有库存，按原单位核对）' : '') : row.buy+' 克')
