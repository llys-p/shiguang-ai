// Shared, bounded real-photo lookup. No guest token, role, history or AI credentials enter this API.
import { reactive } from 'vue'
import { request,apiRoot } from './preview-request'
const entries=reactive({}), queue=[],pending=new Set()
let running=0,scheduled=null,pausedUntil=0
const clean=x=>String(x??'').trim().normalize('NFKC').replace(/\s+/g,' ')
const sensitive=/电话|手机号|姓名|地址|身份证|住址|室友|隐私|住在|身高|体重|糖尿病|病人|过敏|忌口|我的|给我|账号|微信|病历|患者|密码|学号|邮箱|https?|www[.]|@[a-z]/i
function basic(s,max){return s.length>=2&&s.length<=max&&/^[\p{L}\p{M}\p{N} ·・（）、()\-]+$/u.test(s)&&!sensitive.test(s)&&!/\d{4,}/.test(s)}
function query(title,ingredients){const t=clean(title),rows=[...new Set((Array.isArray(ingredients)?ingredients:[]).map(i=>clean(typeof i==='string'?i:i?.name||i?.ingredientName||'')).filter(x=>basic(x,16)))].slice(0,24);if(!basic(t,42))return null;const key=JSON.stringify([t,rows.slice().sort()]);return {title:t,ingredients:rows,key}}
const sourceOkay=url=>typeof url==='string'&&/^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^\s]+$/i.test(url)
const licenseOkay=url=>typeof url==='string'&&/^https:\/\/(?:(?:www\.)?creativecommons\.org|commons\.wikimedia\.org)\/[^\s]*$/i.test(url)
const servedRoute=/^\/api\/recipe-images\/content\/[a-f0-9]{64}\.(?:jpg|jpeg|png|webp)$/i
function checked(p){
 if(!p||p.kind!=='licensed'||!servedRoute.test(p.src)||!sourceOkay(p.source)||!licenseOkay(p.licenseUrl)||typeof p.author!=='string'||!p.author.trim()||typeof p.license!=='string'||!p.license.trim())return null
 const origin=apiRoot.replace(/\/api\/?$/,'');const src=origin+p.src
 return {...p,src,name:p.title,originalTitle:p.originalTitle||p.title,network:true}
}
function put(key,value,life){entries[key]={...value,expires:Date.now()+life};const keys=Object.keys(entries);if(keys.length>120)for(const k of keys.slice(0,keys.length-120)){if(!pending.has(k))delete entries[k]}}
function later(){if(scheduled!=null||!queue.length||running>=1)return;scheduled=setTimeout(tick,Math.max(100,pausedUntil-Date.now()))}
function tick(){
 scheduled=null;if(!queue.length||running>=1)return
 if(pausedUntil>Date.now()){later();return}
 const item=queue.shift();running++;const complete=(status,photo)=>{
 running--;pending.delete(item.key);const life=status==='found'?1000*60*25:status==='not_found'?1000*60*15:1000*45
 pausedUntil=Math.max(pausedUntil,Date.now()+(status==='busy'||status==='unavailable'?5000:1900))
 put(item.key,{status,photo},life);later()
 }
 try {request({url:apiRoot+'/recipe-images/search',method:'POST',data:{title:item.title,ingredients:item.ingredients},header:{'content-type':'application/json'},timeout:18000,
 success:r=>{const reply=r?.data||{},p=checked(reply.photo);complete(p?'found':(['not_found','unavailable','unsupported','busy'].includes(reply.status)?reply.status:'unavailable'),p)},
 fail:()=>complete('unavailable',null)})}catch{complete('unavailable',null)}
}
export function photoLookup(title,ingredients,options={}){
 const item=query(title,ingredients);if(!item)return {status:'unsupported',photo:null}
 const c=entries[item.key];if(c&&Date.now()<c.expires&&!options.retry)return c
 if(pending.has(item.key)){if(options.priority){const i=queue.findIndex(q=>q.key===item.key);if(i>0)queue.unshift(queue.splice(i,1)[0])}return {status:'searching',photo:null}}
 if(options.start===false)return c||{status:'idle',photo:null}
 if(queue.length>=25){if(!options.priority)return c||{status:'busy',photo:null};const displaced=queue.pop();if(displaced)pending.delete(displaced.key)}
 pending.add(item.key)
 // "searching" is returned synchronously but the request runs after rendering.
 // No reactive mutation occurs here while a Vue computed or render is evaluating.
 if(options.priority)queue.unshift(item);else queue.push(item);later()
 return {status:'searching',photo:null}
}
