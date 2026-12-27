// 食光 AI · 厨房编辑笔记。只匹配项目的已核验版本，不用相似名称猜做法。
import knowledge from './cookbook-knowledge.json'
import guides from './cookbook-guides.json'
export const cookbookSources = knowledge.sources
export const cookbookNotes = knowledge.notes
const dict = new Map(guides.map(g=>[g[0],g]))
const norm = value=>String(value??'').normalize('NFKC').replace(/\s+/g,'').toLowerCase()
const names = rows=>rows.map(v=>norm(typeof v==='string'?v:(v?.name||v?.ingredientName||''))).filter(Boolean).sort().join('|')
const link = id=>({title:cookbookSources[id].title,url:cookbookSources[id].url})
export function getCookingGuide(recipe) {
 if (!recipe||typeof recipe!=='object')return null
 const dish=recipe.dish||recipe
 const variants=[recipe,dish];if(variants.some(x=>x.isSubstituted||x.hasSubstitution||x.isAlternative||x.substituted||x.isCustom||x.isAiGenerated||x.ownerId||['CUSTOM','USER','USER_CREATED','AI','AI_GENERATED','IMPORTED'].includes(String(x.source||'').toUpperCase())))return null
 const g=dict.get(Number(dish.id))
 if(!g||norm(dish.title||dish.name)!==norm(g[1]))return null
 const items=recipe.ingredients||dish.ingredients
 if(Array.isArray(items)&&items.length&&names(items)!==g[2])return null
 const [id,title,,steps,tip,sourceIds,original]=g
 const extra=sourceIds.map(link), origin=original?{title:original[0],url:original[1]}:null
 return {id,title,steps:[...steps],tips:[tip],editorNote:origin?'烹饪说明：根据本页配料和公开教程，自行整理操作与观察点，不是原作者逐字说明。食材用量以当前份数清单为准；加热时间按厚度、锅具与实际状态调整。':'烹饪说明：按本页配料独立整理。用量以当前份数清单为准；加热时间看食材厚度与实际状态。',sourceIds:[...sourceIds],sourceLinks:origin?[origin,...extra]:extra}
}
export function lookupCookingNotes(text,limit=3) {
 const q=norm(text);if(!q)return []
 const max=Math.max(0,Math.min(5,Math.floor(Number(limit)||0)))
 return cookbookNotes.map((v,i)=>({v,i,score:v.keywords.reduce((n,k)=>q.includes(norm(k))?n+Math.min(k.length,9):n,0)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,max).map(x=>x.v)
}

const sourceStepSignatures={"1":"1pvikgw.16phcos","2":"kz0tct.125qbl1","3":"1mm6br.15tvzmt","4":"i39s43.1dm0we9","5":"1ah9jeu.146f74c","6":"1305383.1gowihd","7":"1qfzrf0.838b6k","8":"ubr779.1s00idp","9":"n4vtms.pcgu82","10":"1emrkg5.1y226dx","11":"bdv5k7.1q945lh","12":"13vez3c.1qd2uje","13":"wzi7cu.8yii6i","14":"pm84nb.1xkbdwt","15":"8675t5.y0a8tx","16":"1jb4lou.pwwadq","17":"2zbx2n.1urno6d","18":"x2zay9.27cbzd","19":"17q2xkk.14ptink","20":"1mrcqm3.1s3zz8r","21":"1qgo6nt.1tin759","22":"sd5mr2.1epzpnm","23":"7afxny.golwqc","24":"1ldxk69.ezcxcd","25":"18h81tc.175vgte","26":"mnqilo.dyb1ai","27":"2ij6kb.1n0fluv","28":"zfyiir.1g70tjr","29":"c8gvn4.1cjg4lq","30":"iy77ci.jivdwq","31":"1ujelmb.15icugt","32":"1p35a7y.1d5nh8a","33":"qbue10.1vw5xza","34":"16kw99d.1t8odzv","35":"1bc9xpw.tlrfwe","926001":"15ejwf7.3kd8n7","926002":"eex374.10upibe","926003":"czoaa8.1ghpzjw","926004":"4yhyqw.1cpdr2c","926005":"mel50u.tdl4tq","926006":"tvad9p.1r6xqf3","926007":"9lzpjp.myrflz","926008":"utg19f.1hixvob","926009":"1c3s46a.1r8getu","926010":"h19jul.1y82iax","926011":"180g049.ml7i6r","926012":"1tmkh14.1domi96","926013":"pbchqe.80ebgw","926014":"1319y14.1dicmw0","926015":"17hnrsx.1mdz68f","926016":"kmsyh3.15wau0v","926017":"14f0osy.8buym6","926018":"51nnwn.1f3czb1","926019":"1i0ekwu.1urupl4","926020":"19hxuv4.1vsptiq","926021":"te451p.1913war","926022":"10r3ru.hkcois","926023":"12le8a3.yejd1v","926024":"stz4v9.w0a47z","926025":"1g089br.1w6ft65","926026":"elm0cx.1iifljh","926027":"d33wj4.1x5ait6","926028":"sao7i2.p3ipxm","926029":"1940i51.1kx6siz","926030":"1lumrzp.4wjfi5","926031":"1719rfd.oah3lt","926032":"1vcsb84.l3kuee","926033":"jbniea.d5lxl4","926034":"16g0rn5.10l8lnl","926035":"dfnmyk.1esg35q","926036":"tydgct.1yw8xpp","926037":"u4mzwg.vcl34u","926038":"6ycyhg.c9vp56","926039":"1dtcfba.11iwhkq","926040":"h7jwlu.u0wp52","926041":"1mtqs1g.19nuwx0","926042":"wzsywz.hjvi77","926043":"1u1yxpo.12jiii8","926044":"7a9h4j.1gj6r8f","926045":"30qsrw.1sluvl8","926046":"1k4yrcn.c330xf","926047":"5nfnmn.lonrhl","926048":"4ak48c.gtb15s","926049":"12j0rkp.19h4do3","926050":"s5keag.wjw65g","926051":"11sxcnj.m3uf5t","926052":"1k81hbb.1lc8it5","926053":"1qvry76.1c2gp1o","926054":"8vhzbk.l0ilye","926055":"16em9hy.j3w4vo"}
const stepSignature=steps=>{let s=JSON.stringify(steps),a=2166136261,b=1995362629;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),0x9e3779b1)}return (a>>>0).toString(36)+'.'+(b>>>0).toString(36)}
export function cookingStepCount(id,title,fallback) {
  const g=dict.get(Number(id));return g&&norm(g[1])===norm(title)?g[3].length:fallback
}
export function applyCookingSteps(recipe) {
 if(!recipe||(recipe.customRecipe&&!recipe.atlasKey)||recipe.ownerId||recipe.flavorTips?.length||recipe.flavorExtras?.length||recipe.isSubstituted||recipe.detailVariant||recipe.substitution||recipe.dish?.customRecipe)return recipe
 const g=getCookingGuide(recipe);
 if(!g||!Array.isArray(recipe.steps))return recipe
 const original=sourceStepSignatures[g.id];
 if(stepSignature(recipe.steps)!==original)return recipe
 return {...recipe,steps:[...g.steps]}
}
export function hasCanonicalCookingSteps(recipe,g) {
 return Boolean(g&&Array.isArray(recipe?.steps)&&stepSignature(recipe.steps)===stepSignature(g.steps))
}

export function catalogPhotoIngredients(id,title){const g=dict.get(Number(id));return g&&norm(g[1])===norm(title)?g[2].split('|'):null}
