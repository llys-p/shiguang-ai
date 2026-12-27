// Generated recipes are not allowed to choose file paths or image URLs.
// The matcher consults only verified catalog entries and locally shipped files.
// No persistence, network request, or provider account is required.
import atlas from './kitchen-atlas.json'
import { localRecipePhoto } from './recipe-photos'
import { atlasPhoto } from './atlas-recipes'
import { exactFood, localPhoto } from './pantry-food-guide'

function text(x, max=100) { return typeof x==='string'?x.trim().slice(0,max):'' }
function key(x) { return text(x).replace(/\s+/g,'').toLowerCase() }
const words=s=>s?s.split(' '):[]
const canonMap=new Map()
for(const group of [
  '番茄 西红柿','鸡蛋 全蛋 蛋液 全蛋液 鸡蛋液','西兰花 绿花椰菜 青花菜','虾仁 鲜虾仁 去壳虾仁',
  '大米 白米 粳米','米饭 白米饭 冷米饭 剩米饭 熟米饭 隔夜饭 隔夜米饭 熟白米饭',
  '西柚 葡萄柚','食盐 盐 细盐','清水 水 饮用水 凉白开 凉开水 温水 热水 沸水',
  '食用油 油 植物油 菜籽油 玉米油 色拉油 花生油 葵花籽油','白砂糖 白糖 细砂糖 糖',
  '小葱 葱 葱花 香葱 青葱 大葱','生姜 姜 姜片 姜末','大蒜 蒜 蒜瓣 蒜末 蒜头',
  '黑胡椒 黑胡椒粉 现磨黑胡椒','白胡椒 白胡椒粉 胡椒粉','淀粉 玉米淀粉 生粉 水淀粉',
  '大豆豆腐 豆腐 嫩豆腐 北豆腐 南豆腐 老豆腐 水豆腐 石膏豆腐','猪肉末 肉末 猪肉馅 猪绞肉',
  '牛肉末 牛绞肉 牛肉馅','豆瓣酱 郫县豆瓣酱 红油豆瓣酱','鸡胸肉 鸡脯肉 去皮鸡胸肉',
  '鸡腿肉 去骨鸡腿肉 去皮鸡腿肉','花生 花生米 炒花生米 熟花生米 油炸花生米',
  '五花肉 猪五花 猪五花肉 带皮五花肉 带皮猪五花肉','猪瘦肉 瘦猪肉 猪里脊 猪里脊肉 里脊肉 猪肉丝',
  '黑木耳 木耳 水发木耳','红薯 地瓜 番薯 蜜薯','白蘑菇 口蘑','低筋面粉 低粉 低筋粉',
  '浓缩咖啡 意式浓缩 浓缩咖啡液 espresso','西米 小西米','红茶 红茶包 红茶茶包 红茶茶叶',
  '黄油 无盐黄油 淡味黄油','牛奶 全脂牛奶 纯牛奶 鲜牛奶','红豆 赤小豆','淡奶油 稀奶油',
  '熟鹰嘴豆 煮熟的鹰嘴豆 罐头鹰嘴豆','海苔 即食海苔 海苔片','爆裂玉米 爆米花玉米 爆裂玉米粒',
  '糖粉 糖霜','小米椒 小米辣','吐司 白吐司 吐司片','花椒 花椒粉 花椒粒'
]){const a=words(group);for(const n of a)canonMap.set(n,a[0])}
function canon(x){const k=key(x);return canonMap.get(k)||k}
const neutral=new Set(words('清水 食盐 食用油 白砂糖 小葱 生姜 大蒜 生抽 老抽 酱油 米醋 陈醋 香醋 白胡椒 黑胡椒 料酒 淀粉 鸡精 味精 香油 芝麻油 蚝油').map(canon))
const ingredientNames=r=>(Array.isArray(r?.ingredients)?r.ingredients:Array.isArray(r?.items)?r.items:[]).slice(0,60).map(o=>text(typeof o==='string'?o:o?.name||o?.ingredientName||o?.ingredient?.name,64)).filter(Boolean)
const dishTitle=r=>text(r?.title||r?.name||r?.dish?.title,70)
const known=new Map()
function register(photo,aliases,required,extra=[],seasonings=neutral) {
  if(!photo || !['licensed','public-domain','original'].includes(photo.kind))return
  const p=verified(photo,aliases[0]); if(!p)return
  const groups=required.map(group=>String(group).split('|').map(canon))
  if(!groups.length)return
  const allowed=new Set([...groups.flat(),...extra.map(canon)])
  const rec={p,groups,allowed,seasonings}
  for(const n of aliases){const k=key(n);if(k&&!known.has(k))known.set(k,rec)}
}
const localPath=/^\/static\/(?:recipe-images|kitchen-photos|kitchen-thumbs|atlas-ingredients|ai-recipe-photos)\/[a-zA-Z0-9_-]+\.(?:jpe?g|webp|png)$/i
export function allowedPhotoLink(v){
  return typeof v==='string' && /^https:\/\/(?:commons\.wikimedia\.org|creativecommons\.org|github\.com)\/[^\s]*$/i.test(v)
}
function licenseLink(p){
  if(allowedPhotoLink(p.licenseUrl))return p.licenseUrl
  const l=text(p.license).toUpperCase()
  if(l.startsWith('CC0'))return 'https://creativecommons.org/publicdomain/zero/1.0/'
  const m=/^CC (BY(?:-SA)?) ([1-4]\.0)$/.exec(l)
  return m?'https://creativecommons.org/licenses/'+m[1].toLowerCase()+'/'+m[2]+'/':''
}
function verified(p,name){
  const source=p?.source||p?.sourceUrl
  if(!p||!localPath.test(p.src)||!text(p.author)||!text(p.license)||!allowedPhotoLink(source)||!['licensed','public-domain','original'].includes(p.kind))return null
  return {name,originalTitle:p.sourceTitle||p.title||name,src:p.src,author:p.author,license:p.license,source,licenseUrl:licenseLink(p),changes:p.changes||p.modifications||'等比缩放及 JPEG 压缩；照片保留原许可。'}
}
const additions=[
  ['mapo','麻婆豆腐','Sichuanfoodlover','CC BY-SA 4.0','Authentic_Mapo_Tofu.jpg',
    ['麻婆豆腐','川味麻婆豆腐'],['豆腐','猪肉末|牛肉末','豆瓣酱'],words('豆豉 辣椒粉 辣椒面 花椒 辣椒油 辣椒 干辣椒 蒜苗 高汤 肉汤 青蒜')],
  ['egg-rice','蛋炒饭','Tofu fighting','CC BY-SA 4.0','Egg_Fried_Rice_from_a_Chinese_Home.jpg',
    ['蛋炒饭','鸡蛋炒饭','家常蛋炒饭','葱花蛋炒饭'],['鸡蛋','米饭'],[]],
  ['kung-pao','宫保鸡丁','Huihermit','CC0 1.0','Gongbao_Jiding_Iron_Pot_in_China.jpeg',
    ['宫保鸡丁','宫爆鸡丁'],['鸡胸肉|鸡腿肉|鸡肉','花生'],words('干辣椒 辣椒 花椒 小米椒 青椒 辣椒粉 豆瓣酱')],
  ['braised-pork','红烧肉','lazy fri13th','CC BY 2.0','Red_braised_pork_belly.jpg',
    ['红烧肉','家常红烧肉','红烧五花肉'],['五花肉'],words('冰糖 八角 香叶 桂皮 黄酒 绍兴酒 花雕酒 花椒')],
  ['yuxiang-pork','鱼香肉丝','gigijin','CC BY-SA 2.0','Stir_fried_pork_shreds_with_chilli_sauce.jpg',
    ['鱼香肉丝','家常鱼香肉丝'],['猪瘦肉','黑木耳'],words('黑木耳 胡萝卜 青椒 红椒 泡椒 泡红椒 泡姜 豆瓣酱 笋 冬笋 竹笋 郫县豆瓣 泡辣椒')]
]
function packagedDishPhoto(file){
  let src='/static/kitchen-photos/ai-'+file+'.jpg'
  // #ifdef MP-WEIXIN
  src='/static/ai-recipe-photos/'+file+'.jpg'
  // #endif
  return src
}
for(const [file,title,author,license,slug,aliases,req,extra] of additions)
  register({src:packagedDishPhoto(file),title,sourceTitle:slug.replace(/_/g,' '),author,license,kind:'licensed',source:'https://commons.wikimedia.org/wiki/File:'+slug},aliases,req,extra)
for(const [id,n,a,req,extras] of [
  [1,'番茄炒蛋','番茄炒鸡蛋 西红柿炒鸡蛋 西红柿炒蛋 鸡蛋炒番茄 鸡蛋炒西红柿 家常番茄炒蛋', ['番茄','鸡蛋'],''],
  [8,'西兰花炒虾仁','西兰花虾仁 虾仁炒西兰花',['西兰花','虾仁'],''],
  [26,'凉拌金针菇','拌金针菇 蒜香凉拌金针菇',['金针菇'],'小米椒 香菜 熟白芝麻 白芝麻 辣椒油'],
  [31,'蒸水蛋','水蒸蛋 鸡蛋羹 蒸蛋羹 清蒸蛋羹',['鸡蛋'],'']
])register(localRecipePhoto(id,n),[n,...words(a)],req,words(extras))
const atlasDetails={
  3:['红豆羹','红豆','冰糖'],9:['黄油曲奇','黄油 低筋面粉','糖粉 鸡蛋'],11:['香蕉马芬','香蕉 低筋面粉 鸡蛋','牛奶 泡打粉'],
  12:['蛋挞 奶香蛋挞','蛋挞皮 鸡蛋 牛奶','淡奶油'],14:['蔓越莓司康','低筋面粉 蔓越莓干 淡奶油','泡打粉'],
  19:['柠檬红茶','红茶 柠檬','冰块 蜂蜜 冰糖'],20:['西瓜汁','西瓜','冰块'],24:['热拿铁咖啡','浓缩咖啡 牛奶',''],
  26:['原味爆米花','爆裂玉米',''],27:['烤红薯 烤地瓜','红薯',''],28:['海苔饭团','大米|米饭 海苔',''],
  30:['烤鹰嘴豆','熟鹰嘴豆',''],31:['花生酱香蕉吐司','吐司 香蕉 花生酱',''],32:['烤苹果片','苹果',''],
  43:['杨枝甘露 港式杨枝甘露','芒果 西柚 西米 椰浆','牛奶 淡奶油 冰块 冰糖'],51:['姜撞奶','生姜 牛奶','冰糖']
}
for(const row of atlas.recipes||[]){
  const k=Number(String(row.key).slice(5)),meta=atlasDetails[k]
  if(!meta||!row.photo)continue
  register(atlasPhoto(926000+k,row.title),[row.title,...words(meta[0])],words(meta[1]),[...words(meta[2]),...(row.items||[]).map(it=>it.name)],new Set(['清水']))
}
function dishPhoto(recipe,names){
  const rec=known.get(key(dishTitle(recipe))); if(!rec||!names.length)return null
  const ingredients=new Set(names.map(canon))
  if(!rec.groups.every(group=>group.some(n=>ingredients.has(n))))return null
  if([...ingredients].some(n=>!rec.seasonings.has(n)&&!rec.allowed.has(n)))return null
  return rec.p
}
// Ingredient pictures are never taken from a similar recipe. Do not relax this to substring matches.
function ingredientPhotos(names){
  const out=[],seen=new Set()
  for(const n of [...names.filter(n=>!neutral.has(canon(n))),...names.filter(n=>neutral.has(canon(n)))]){
    const food=exactFood(n)
    if(!food||seen.has(food.key)||((neutral.has(canon(n))) && out.length))continue
    const p=verified(localPhoto(food),food.name)
    if(p){seen.add(food.key);out.push(p)}
    if(out.length>=4)break
  }
  return out
}
const actions=[
  ['cut','切配',/切(?:成|片|条|丝|块|段|丁|碎|半|开)|去皮|改刀|削皮/],
  ['mix','拌匀',/搅(?:拌|打)|拌匀|混匀|打散|搅匀|翻拌|混合/],
  ['wok','炒制',/翻炒|煸炒|爆香|快炒|炒散|炒匀|炒至/],
  ['pot','蒸煮',/煮开|煮沸|蒸熟|蒸制|焯水|煮至|炖煮|小火煮|焖煮|大火蒸/],
  ['serve','装盘',/装盘|盛盘|盛出|装碗|摆盘/]
]
function processSteps(recipe){
  const steps=Array.isArray(recipe?.steps)?recipe.steps:[]
  const items=steps.slice(0,30).map((s,i)=>({i:i+1,s:text(typeof s==='string'?s:(s?.description||s?.instruction||s?.text||s?.title),240)})).filter(x=>x.s)
  // Show first, midpoint, and last for a real overview. Never guess a step or generate a fake photo.
  const positions=items.length>2?[0,Math.floor((items.length-1)/2),items.length-1]:items.map((_,i)=>i)
  return positions.map(i=>{const {s,i:n}=items[i];const found=actions.find(x=>x[2].test(s)),lead=(s.split(/[。；;]/)[0]||s)
    return {number:n,label:found?found[1]:'步骤 '+n,src:found?'/static/tutorial/'+found[0]+'.svg':'',text:lead.length>34?lead.slice(0,33)+'…':lead}})
}
export function resolveRecipeVisual(recipe={}){
  const names=ingredientNames(recipe)
  return {title:dishTitle(recipe),dish:dishPhoto(recipe,names),ingredients:ingredientPhotos(names),steps:processSteps(recipe)}
}
export function visibleRecipeVisual(m,failed=[]){
  const broken=new Set(Array.isArray(failed)?failed:[])
  if(m.dish&&!broken.has(m.dish.src))return {kind:'dish',photos:[m.dish],steps:[]}
  const refs=m.ingredients.filter(p=>!broken.has(p.src)).slice(0,3)
  if(refs.length)return {kind:'ingredients',photos:refs,steps:[]}
  if(m.steps.length)return {kind:'steps',photos:[],steps:m.steps.map(s=>broken.has(s.src)?{...s,src:''}:s)}
  return {kind:'empty',photos:[],steps:[]}
}
export function publicDishSearchUrl(recipeTitle){
  const s=text(recipeTitle,70)
  // Never transmit a conversation, inventory, health data, or URL; only an intentional, human-readable dish name.
  if(!s||s.length>36||!/^[-A-Za-zÀ-ÖØ-öø-ÿ\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af0-9 ·・（）()]+$/u.test(s))return ''
  return 'https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search='+encodeURIComponent(s)
}
