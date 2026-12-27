import { currentRoleId, roleStorageKey } from './roles'
import { readHousehold } from './household'
import { getPlanEntries, planWeekDates, todayDate } from './meal-plan'
import { readActualMeals } from './progress'
import { kitchenShoppingRows, readKitchenShopping } from './kitchen-shopping'
import { go } from './kitchen'
import { GROUPS, autoPick, cleanPrefs, dayLedger, localDay, makeReminders, markHint } from './xiaoguang-rules'
export { GROUPS, autoPick }
const BASE='xiaoguangV1'
export const XG_CHANGE='sg:xg-state', XG_JUMP='sg:xg-jump'
export function activePage(){try{const pages=getCurrentPages();return String(pages[pages.length-1]?.route||'').replace(/^\/+/,'').replace(/^pages\//,'')}catch{return ''}}
function read(owner,now){const stored=uni.getStorageSync(roleStorageKey(BASE,owner));if(stored&&stored.v!==1)throw Error('提醒设置暂不可读');return {v:1,prefs:cleanPrefs(stored?.prefs),ledger:dayLedger(stored?.ledger,localDay(now))}}
export function loadXg(now=Date.now()){
  const owner=currentRoleId(),state=read(owner,now),today=localDay(now)
  // Read without running the household's legacy-ID migration. Reminders do not modify inventory.
  let household,plans,eaten,shopping=[]
  try{household=readHousehold(false)}catch{}
  try{plans=getPlanEntries()}catch{}
  try{eaten=readActualMeals()}catch{}
  if(household&&plans){try{const week=new Set(planWeekDates(today));shopping=kitchenShoppingRows(plans.filter(p=>week.has(p.date)),household,readKitchenShopping())}catch{}}
  const items=makeReminders({now,household:household||{},plans:household&&eaten?plans||[]:[],eaten:eaten||[],shopping})
  return {...state,owner,items}
}
function update(owner,apply){
  if(!owner||owner!==currentRoleId())return false
  const now=Date.now(),state=read(owner,now);apply(state,now)
  uni.setStorageSync(roleStorageKey(BASE,owner),state)
  uni.$emit(XG_CHANGE,{owner})
  return true
}
export function noteXg(owner,id,action){return update(owner,(s,now)=>{s.ledger=markHint(s.ledger,id,action,now)})}
export function setXgPref(owner,key,value){return update(owner,s=>{
  if(key==='enabled'||key==='still')s.prefs[key]=!!value
  else if(GROUPS.some(g=>g.id===key))s.prefs.groups[key]=!!value
})}
let pending=null
export function jumpXg(owner,item){
  if(!owner||owner!==currentRoleId()||!['stock','shop','meal'].includes(item?.dest))return false
  const day=todayDate(),page=item.dest==='meal'?'plan':'pantry'
  pending={owner,page,section:item.dest,day,until:Date.now()+30000}
  if(activePage()===page)uni.$emit(XG_JUMP,page)
  else go(page)
  return true
}
export function takeXgJump(page){
  if(!pending)return null
  if(Date.now()>pending.until||pending.owner!==currentRoleId()){pending=null;return null}
  if(pending.page!==page||activePage()!==page)return null
  const request=pending;pending=null;return request
}

/** uni-button is a custom element on H5. Keep native-like keyboard semantics. */
export function xgActivateKey(event){
  // #ifdef H5
  if(!event||event.defaultPrevented||!['Enter',' ','Spacebar'].includes(event.key))return
  const target=event.target?.closest?.('[data-xg-kb]')
  if(!target||target.disabled||target.hasAttribute('disabled')||target.getAttribute('aria-disabled')==='true')return
  event.preventDefault();event.stopPropagation()
  if(!event.repeat)target.click()
  // #endif
}
