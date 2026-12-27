// Pure local reminder policy; no storage reads/writes, clocks, network or notifications here.
export const GROUPS=[{id:'fresh',label:'食材日期'},{id:'meal',label:'饭点计划'},{id:'shop',label:'采购清单'}]
export const HOUR=3600000
const DAY_RE=/^\d{4}-\d{2}-\d{2}$/
const clip=(s,n=24)=>String(s||'').trim().slice(0,n)
function days(s){if(!DAY_RE.test(s))return NaN;const t=Date.parse(s+'T12:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?t/864e5:NaN}
function summary(rows,n=2){return rows.slice(0,n).map(r=>clip(r.name,12)).join('、')+(rows.length>n?'等 '+rows.length+' 种':'')}
export function localDay(now){const d=new Date(now);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function makeReminders({now=Date.now(),household={},plans=[],eaten=[],shopping=[]}={}){
  const out=[],d=new Date(now),day=localDay(now),m=d.getHours()*60+d.getMinutes(),today=days(day)
  const raw=Object.entries(household.storage||{}).flatMap(([id,row])=>{
    const grams=household.stock?.[id]??(household.custom||[]).find(x=>String(x.id)===id)?.grams
    const diff=days(row?.expires)-today
    return Number(grams)>0&&Number.isFinite(diff)&&diff<=3&&clip(row?.name)?[{id,name:row.name,expires:row.expires,diff}]:[]
  }).sort((a,b)=>a.diff-b.diff||String(a.id).localeCompare(String(b.id)))
  const old=raw.filter(r=>r.diff<0),near=raw.filter(r=>r.diff>=0)
  if(old.length)out.push({id:'past',group:'fresh',priority:0,pose:'care',title:'核对一下食材的标注日期',body:summary(old)+'已过你标注的日期，先核对包装和保存情况。',action:'核对库存',dest:'stock'})
  if(near.length)out.push({id:'near',group:'fresh',priority:near[0].diff===0?1:3,pose:'care',title:near[0].diff===0?'今天有食材到标注日期':'这几样食材可以优先安排',body:summary(near)+'的标注日期在三天内，最近的是 '+near[0].expires.slice(5).replace('-','月')+'日。',action:'查看临期食材',dest:'stock'})
  const slot=m>=360&&m<600?'breakfast':m>=630&&m<840?'lunch':m>=990&&m<1200?'dinner':''
  const done=new Set([...(household.cooked||[]),...eaten.map(r=>r.key)])
  const meal=slot?plans.filter(p=>p.date===day&&p.meal===slot&&!done.has(p.key)&&clip(p.detail?.dish?.title)):[], name={breakfast:'早餐',lunch:'午餐',dinner:'晚餐'}[slot]
  if(meal.length)out.push({id:'meal-'+slot,group:'meal',priority:2,pose:'happy',title:name+'有安排啦',body:'今天的'+name+'计划里有「'+clip(meal[0].detail.dish.title,16)+'」'+(meal.length>1?'等 '+meal.length+' 道菜':'')+'。',action:'打开今日计划',dest:'meal'})
  const items=shopping.filter(r=>clip(r.name)&&((Number(r.buy)>0)||r.unitOnly))
  if(items.length)out.push({id:'shop',group:'shop',priority:4,pose:'wave',title:'去超市前，带上这张清单',body:'本周采购清单还有 '+items.length+' 项：'+summary(items,2)+'。',action:'去采购',dest:'shop'})
  return out.sort((a,b)=>a.priority-b.priority)
}
export function cleanPrefs(value){const p=value&&typeof value==='object'?value:{};return {enabled:p.enabled!==false,still:p.still===true,groups:Object.fromEntries(GROUPS.map(g=>[g.id,p.groups?.[g.id]!==false]))}}
export function dayLedger(old,day){const s=old?.day===day?old:{};return {day,seen:{...(s.seen||{})},dismissed:{...(s.dismissed||{})},laterUntil:Number(s.laterUntil)||0,laterId:typeof s.laterId==='string'?s.laterId:'',lastAt:Number(s.lastAt)||0,count:Math.min(9,Math.max(0,Number(s.count)||0))}}
export function autoPick(items,prefs,ledger,now){
  const hour=new Date(now).getHours()
  if(!prefs.enabled||hour<7||hour>=21||now<ledger.laterUntil)return null
  const eligible=items.filter(i=>prefs.groups[i.group]&&!ledger.dismissed[i.id])
  // A user-requested snooze may re-surface the same still-relevant reminder once.
  if(ledger.laterId&&now>=ledger.laterUntil){const later=eligible.find(i=>i.id===ledger.laterId);if(later)return later}
  if(ledger.count>=3||(ledger.lastAt&&now-ledger.lastAt<90*60000))return null
  return eligible.find(i=>!ledger.seen[i.id])||null
}
export function markHint(ledger,id,action,now){
  const s={...ledger,seen:{...ledger.seen},dismissed:{...ledger.dismissed}}
  if(action==='show'){s.seen[id]=true;s.count++;s.lastAt=now;if(s.laterId===id){s.laterId='';s.laterUntil=0}}
  if(action==='today'){s.dismissed[id]=true;if(s.laterId===id){s.laterId='';s.laterUntil=0}}
  if(action==='later'){s.laterId=id;s.laterUntil=now+30*60000}
  return s
}
