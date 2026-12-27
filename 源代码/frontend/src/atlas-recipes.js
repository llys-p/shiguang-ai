// Local editorial recipes use a reserved public id range, never server dish ids.
// No network calls or writes on read: all planning/favorite actions require a click.
import data from './kitchen-atlas.json'
import { cookingStepCount } from './cookbook-guide'

const BASE = 926000
export const groups = [
  ['replica','人气复刻'],['dessert','甜品甜点'],['baking','烘焙'],['drinks','饮品奶茶'],['snacks','休闲零食']
]
const topicInfo = [
  ['tea-room','在家做一杯茶','鲜果茶、奶茶与复刻茶饮，按自己的口味调整。'],
  ['mango-table','芒果的几种吃法','从西米露到手拿芒果船，用同一种水果换口感。'],
  ['oven-time','烤箱下午茶','饼干、司康和小蛋糕，找一份适合手头厨具的点心。']
]
const oldTools = {炒锅:1,汤锅:2,电饭煲:3,蒸锅:4,碗:5,筷子:6,漏勺:7}
const toolTypes = Object.fromEntries(Object.entries(oldTools).map(([k,v])=>[v,k]))
const ing = new Map(data.ingredients.map(r => [r.key,r]))
const resolveAlias = x => String(x||'').normalize('NFKC').toLowerCase().replace(/固体/g,'固态').replace(/西红柿/g,'番茄').replace(/风味/g,'').replace(/[\s·、，,。!！（）()【】/－—\-]/g,'')
const categoryMap = {甜品:'dessert',杨枝甘露:'dessert',烘焙:'baking',饮品:'drinks',零食:'snacks',人气复刻:'replica'}
const category = slug => groups.find(g=>g[0]===slug)?.[1] || '家常菜'
const idFor = key => /^sg26-\d+$/.test(key) ? BASE + Number(key.slice(5)) : null
const rowById = new Map(data.recipes.map(r=>[idFor(r.key),r]).filter(p=>p[0]))
export const atlasRow = id => rowById.get(Number(id))
export function atlasPhoto(id,title) {
  const r=atlasRow(id),p=r?.photo
  if(r?.title!==title || !p?.src || !p.author || !p.source || !p.license || !['licensed','public-domain','original'].includes(p.kind)) return null
  // #ifdef MP-WEIXIN
  if(p.mpSrc)return {...p,src:p.mpSrc}
  // #endif
  return p
}
export function atlasGroups(r) {
  if (!r) return []
  const base=categoryMap[r.category],tags=new Set(base?[base]:[])
  if(r.category==='人气复刻' && /茶|水|拿铁|美式|多肉葡萄|芝芝莓莓/.test(r.title))tags.add('drinks')
  for(const [key,label] of groups)if(r.tags?.includes(label))tags.add(key)
  if(r.key==='sg26-44')tags.add('replica')
  return [...tags]
}
function isTopic(r,slug) {
  if(slug.startsWith('atlas-group-'))return atlasGroups(r).includes(slug.slice(12))
  if(slug==='atlas-tea-room')return atlasGroups(r).includes('drinks') && /茶|多肉葡萄|芝芝莓莓/.test(r.title)
  if(slug==='atlas-mango-table')return r.items.some(i=>i.name==='芒果')
  if(slug==='atlas-oven-time')return atlasGroups(r).includes('baking') && r.tools.some(t=>t.includes('烤箱'))
  return false
}
function asCard(r) {
  return {id:idFor(r.key), title:r.title, minutes:r.minutes, intro:r.tip||r.steps[0]||'',
    kind:'ATLAS_'+r.category,kindLabel:categoryMap[r.category]?category(categoryMap[r.category]):r.category,
    keywords:[r.category,...atlasGroups(r).map(category)], flavors:[], tools:r.tools, ingredients:r.items.map(i=>i.name), steps:cookingStepCount(idFor(r.key),r.title,r.steps.length)}
}
const all = [...rowById.values()]
export const atlasSize = all.length
export const atlasGroupRows = groups.map(([slug,label])=>({key:'atlas-group-'+slug,label,count:all.filter(r=>atlasGroups(r).includes(slug)).length})).filter(g=>g.count)
export const atlasTopics = topicInfo.map(([slug,title,intro])=>({slug:'atlas-'+slug,title,intro,count:all.filter(r=>isTopic(r,'atlas-'+slug)).length})).filter(t=>t.count)
export function atlasMatches(query={}) {
  const terms=String(query.q||'').trim().split(/\s+/).filter(Boolean).map(resolveAlias).filter(Boolean)
  return all.filter(r=>{
    if(query.topic && !isTopic(r,query.topic))return false
    if(query.kind && !atlasGroups(r).includes(String(query.kind).replace(/^atlas-group-/,'')))return false
    if(query.maxMinutes && r.minutes>query.maxMinutes)return false
    if(query.tool && !r.tools.includes(toolTypes[query.tool]))return false
    if(query.flavor)return false // no independently maintained flavor labels in this collection
    if(!terms.length)return true
    const hay=resolveAlias([r.title,r.category,...atlasGroups(r).map(category),...r.tools,...r.items.map(i=>i.name),...r.steps].join(' '))
    if(!terms.every(t=>hay.includes(t)))return false
    return true
  }).map(asCard)
}
// A typed, recognizable dish name can open the actual recipe before sending anything to AI.
export function atlasIntent(text) {
  const q=resolveAlias(text);if(q.length<2)return null
  const hits=all.flatMap(r=>{const names=[resolveAlias(r.title),...r.title.split('·').map(resolveAlias)].filter(x=>x.length>=3)
    const score=Math.max(0,...names.filter(x=>q.includes(x)).map(x=>x.length));return score?[{r,score}]:[]}).sort((a,b)=>b.score-a.score)
  return hits.length && hits[0].score>=(hits[1]?.score||0) ? asCard(hits[0].r) : null
}
export function atlasRecommendations({liked=[],disliked=[],favorites=[],recent=[],avoid=[],dislikedNames=[],stock={},preferred=[]}={}) {
  const negative=new Set(disliked), block=new Set(avoid.map(Number))
  const signals=[...liked,...favorites,...recent].map(atlasRow).filter(Boolean)
  const recentCats=new Set(signals.flatMap(atlasGroups)), pref=new Set(preferred.map(Number))
  return all.flatMap((r,idx)=>{
    const ids=r.items.map(i=>i.dbId).filter(n=>Number.isInteger(n))
    if(negative.has(idFor(r.key)) || ids.some(id=>block.has(id)) || r.items.some(i=>dislikedNames.includes(i.name)))return []
    const score=4*atlasGroups(r).filter(c=>recentCats.has(c)).length+ids.filter(id=>stock[id]>0).length+2*ids.filter(id=>pref.has(id)).length
    return [{r,idx,score}]
  }).sort((a,b)=>b.score-a.score||a.idx-b.idx).slice(0,3).map(x=>asCard(x.r))
}
const fmt=n=>Number(n.toFixed(2)).toString()
const keyForName=name=>{let h=2166136261;for(const ch of name){h^=ch.codePointAt(0);h=Math.imul(h,16777619)}return 'c-atlas-'+(h>>>0).toString(36)}
export function atlasDetail(id,requested,household={custom:[],customLinks:{}},catalog=[]) {
  const r=atlasRow(id)
  if(!r) return null
  const base=r.batch?1:Math.max(1,Number(r.servings)||1), servings=Math.min(12,Math.max(1,Math.round(Number(requested)||base))), factor=servings/base
  const ingredientRows = r.items.map(i=>{
    const known=ing.get(i.key), match=catalog.find(x=>known?.id===x.id && i.name===x.name)||catalog.find(x=>i.name===x.name)
    const custom=(household.custom||[]).find(x=>x.name===i.name)
    const propId=match?.id ?? i.dbId ?? custom?.id ?? keyForName(i.name)
    const unit=String(i.unit||'').trim(),val=typeof i.quantity==='number'?i.quantity:null, raw=(val==null?String(i.quantity||''):fmt(val)) + unit
    const plainGram=val!=null && /^(g|克)$/i.test(unit) ? val : (raw.match(/^(\d+(?:\.\d+)?)\s*(?:g|克)(?:茉莉雪芽|饮用水)?$/i)||[])[1]
    const weighed=plainGram!=null && Number(plainGram)>0
    // Household stock/purchase only handles grams. Round up for shopping, retain exact amount in the recipe.
    return {id:propId,name:i.name,grams:weighed?Math.ceil(Number(plainGram)*factor):0,measured:weighed,
      amountText:val!=null?fmt(val*factor)+unit:factor===1?raw:raw+'（原方用量 × '+fmt(factor)+'）'}
  })
  const ref=r.reference||{}, platform=ref.platform||(/xiachufang\.com/.test(ref.url||'')?'下厨房':/douguo\.com/.test(ref.url||'')?'豆果美食':'原作者教程')
  const batchText=r.batch?(factor===1?r.batch:r.batch+' × '+fmt(factor)):''
  const tips=[r.category==='人气复刻'?'作者分享的家庭复刻，不是品牌官方配方。':'家庭做法整理。',r.tip].filter(Boolean)
  return {dish:{id:Number(id),title:r.title,intro:tips.join(' '),minutes:r.minutes},servings,customRecipe:true,atlasKey:r.key,
    batchText,sourceStatus:ref.status||'',ingredients:ingredientRows,tools:r.tools.map((name,i)=>({id:oldTools[name]||800+i,name})),steps:[...r.steps],
    tutorial:ref.url?{platform,author:ref.author||'',url:ref.url,title:ref.title||''}:null,atlasSources:r.moreSources||[]}
}
