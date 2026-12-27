import data from './kitchen-atlas.json'
import { guideDescriptions, guideGroups } from './food-guide-notes'
export { guideGroups }
const groupName=new Map(guideGroups.map(x=>[x.id,x.label]))
const extras = [
[109,'猪肋排','肉的可食部分提供蛋白质和脂肪；称重时要区分带骨和去骨。','选包装完整、冷藏状态良好的带骨肉。','密封防漏冷藏；不近期烹调则分份冷冻。','骨端有碎屑时去除，切肉砧板与即食食材分开。'],
[110,'葱','用量通常少，主要贡献香味而非能量。','选葱白坚实、叶片无黏液的。','去除受损叶，沥干水分再包好冷藏。','洗净叶片夹层的泥沙。'],
[112,'料酒','部分料酒含盐，仍可能有酒精残留。','按标签选择适合烹调的产品，留意是否加盐。','拧紧瓶盖避热避光，开封后按标签保存。','需完全避酒时不要把加热视作一定能除尽酒精。'],
[113,'生抽','给菜肴提供咸鲜味，同时会带入钠。','看配料表和每份钠含量，瓶盖密封完整。','开封后盖紧，按标签要求保存。','先少量加入，尝味后再决定是否放盐。'],
[114,'老抽','是带钠的调味品，用量与色深、配方有关。','查看配料和每份钠，选择密封完好的瓶装。','用后盖紧，避开灶边热气；按标签保存。','从少量开始，先看上色情况再加。'],
[115,'香醋','主要带来酸味，调味型产品可能额外加糖或盐。','按酸度、原料和个人口味选择，检查封口。','拧紧瓶盖，按产品说明避光保存。','少量多次调酸；不能用醋代替清洗生鲜。'],
[117,'熟白芝麻','芝麻籽含脂肪和蛋白质。','闻起来应有正常籽香，避免受潮或有哈喇味的。','开封后密封、避光，量多可小份保存。','含芝麻，对芝麻过敏者须避免。'],
[118,'热水','提供水分，不提供能量。','使用符合饮用要求的水和清洁水壶。','即用即取；需保存时用清洁加盖容器。','倒入适合耐热的容器，饮用前先放至舒适温度。'],
[119,'香椿芽','作为蔬菜提供纤维与风味；不同嫩度和做法差异大。','选嫩芽紧实、无黏液霉变的。','沥干表面水分，包好冷藏并尽快烹调。','洗净、焯水后再入菜。'],
[120,'白胡椒粉','通常只用很少量，主要起增香作用。','选密封、无霉斑、无异常结块的。','密封避潮避光，用干勺取。','扬起粉末会呛，撒入时不要靠近面部。'],
[124,'红薯淀粉','主要提供淀粉，食用量要按实际取用的干粉算。','检查配料表和原料，选干燥、包装无破损的。','密封置于阴凉干燥处，不让湿勺接触干粉。','先用凉水调匀，再加入热汤中搅拌煮熟。'],
[125,'排骨','带骨重量不等于可食肉重，肉和脂肪的占比因部位而异。','挑选来源清楚、冷藏良好、包装防漏的带骨肉。','密封冷藏，接住肉汁；需久存可分装冷冻。','生肉用具和熟食分开，食用时留意碎骨。'],
[126,'陈醋','以酸味调味；是否额外含糖、盐须查看配料。','检查封口，选配料和酸度符合用途的。','密封避光，按标签说明保存。','倒入小勺调量，不要把用过的醋倒回瓶内。'],
[127,'白芝麻','种籽提供脂肪和蛋白质；点缀时通常用量不大。','选干燥、气味正常、无霉变杂质的。','密封避光防潮，取用后盖紧。','对芝麻过敏者须避免。'],
].map(([id,name,nutrition,select,store,prep])=>({key:'db:'+id,id,name,nutrition,select,store,prep,related:[],...(id===120?{per100g:{fdc:170933,state:'干白胡椒粉',kcal:296,protein:10.4,carbs:68.61,fat:2.12,fiber:26.2,sodiumMg:5,url:'https://fdc.nal.usda.gov/food-details/170933/nutrients'}}:{})}))
const raw=Array.isArray(data.ingredients)?data.ingredients:[]
const uniqueNames=new Set(raw.map(x=>x.name))
const rows=[...raw,...extras.filter(x=>!uniqueNames.has(x.name))]
const byName=new Map(rows.map(x=>[x.name,x]))
const byKey=new Map(rows.map(x=>[x.key,x]))
const aliases={'西红柿':'番茄','马铃薯':'土豆','花椰菜':'菜花','花菜':'菜花','包菜':'卷心菜','圆白菜':'卷心菜','圆包菜':'卷心菜','大白菜':'白菜','口蘑':'白蘑菇','鸡脯肉':'鸡胸肉','猪五花':'五花肉','虾肉':'虾仁','盐':'食盐','姜':'生姜','姜片':'生姜','蒜':'大蒜','蒜瓣':'大蒜','蒜头':'大蒜','白糖':'白砂糖','香葱':'小葱','草菇老抽':'老抽','番薯':'红薯','地瓜':'红薯','玉蜀黍':'玉米','生粉':'淀粉','太白粉':'淀粉'}
const altByName={}
for(const [a,n] of Object.entries(aliases)) (altByName[n] ||= []).push(a)
function norm(s) {return String(s||'').trim().replace(/\s+/g,'').toLowerCase()}
const names=new Map([...rows.map(x=>[norm(x.name),x]),...Object.entries(aliases).filter(([,n])=>byName.has(n)).map(([a,n])=>[norm(a),byName.get(n)])])
export const exactFood=(item)=> names.get(norm(typeof item==='string'?item:item?.name))
export const foodKey=(item)=>exactFood(item)?.key || ''
export const getFood=(key)=>byKey.get(key)
export const foodRows=rows.map(r=>({...r, group:guideDescriptions[r.name]?.group||r.group||'flavor', groupLabel:groupName.get(guideDescriptions[r.name]?.group||r.group)||'其他', searchText:[r.name,...(altByName[r.name]||[])].join(' ')}))
export function filterFoods(keyword='',group='all'){const q=norm(keyword);return foodRows.filter(r=>(group==='all'||r.group===group)&&(!q||norm(r.searchText).includes(q)))}
export function recipeId(key){
  let m=/^recipe:([1-9]\d*)$/.exec(String(key));if(m)return Number(m[1])
  m=/^sg26-([1-9]\d*)$/.exec(String(key));if(m)return 926000+Number(m[1])
  return 0
}
const importedRecipes=new Map((Array.isArray(data.recipes)?data.recipes:[]).map(r=>[r.key,r]))
const reverse=new Map()
for(const r of importedRecipes.values())for(const it of (r.items||[])){
  const f=byKey.get(it.key)||exactFood(it);if(!f)continue
  if(!reverse.has(f.key))reverse.set(f.key,new Map())
  reverse.get(f.key).set(r.key,{key:r.key,title:r.title})
}
export function foodRecipes(f){
  const map=new Map()
  for(const x of [...(f?.related||[]),...(reverse.get(f?.key)?.values()||[])]){
    const id=recipeId(x.key)
    if(!id||!x.title||(!String(x.key).startsWith('recipe:')&&!importedRecipes.has(x.key)))continue
    map.set(id,{id,title:importedRecipes.get(x.key)?.title||x.title})
  }
  return [...map.values()]
}
export const sourceRefs={
 handling:'https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety',
 cold:'https://www.foodsafety.gov/keep-food-safe/foodkeeper-app',
 allergens:'https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/food-allergies',
 flour:'https://www.fda.gov/food/buy-store-serve-safe-food/handling-flour-safely-what-you-need-know',
 nutrition:'https://medlineplus.gov/healthdefinitions/nutritiondefinitions.html'
}
const inSet=(n,names)=>names.split(' ').includes(n)
function role(n,group){
  if(inSet(n,'清水 热水 冰块'))return '饮用或烹调时补充水分；加了糖、奶或果汁后的饮品需按加入的材料另算。'
  if(inSet(n,'番茄 冬瓜 黄瓜 白萝卜 白菜 生菜 西瓜'))return '果肉或叶片能给这一餐增加水分和体积，适合与主食、蛋白质食物搭配。'
  if(inSet(n,'土豆 红薯 山药 莲藕 玉米 大米 小米 燕麦 血糯米 面条 米线 粉丝 吐司 包子 西米 糯米粉 低筋面粉 爆裂玉米'))return '其中的淀粉是膳食能量来源；当作主食或甜品配料时，按实际一餐的份量搭配。'
  if(inSet(n,'淀粉 玉米淀粉 红薯淀粉'))return '烹调时主要用于增稠或上浆，其中的淀粉也会计入整道菜的碳水化合物。'
  if(n==='鸡蛋')return '蛋清和蛋黄都含蛋白质，蛋黄还含脂肪。一只蛋可和谷物或蔬菜组成一餐。'
  if(n==='虾仁')return '虾肉提供蛋白质。看包装营养表时要区分原味、调味或含保水剂的产品。'
  if(inSet(n,'猪肋排 排骨'))return '排骨的可食肉部分提供蛋白质；估一餐的肉量时，应扣掉骨头的重量。'
  if(inSet(n,'鸡胸肉 五花肉 腊肠'))return '肉类提供蛋白质，肥瘦和调味会影响脂肪、盐与总能量。'
  if(inSet(n,'豆腐 毛豆 红豆 熟鹰嘴豆 熟黄豆粉 无糖豆浆'))return '为一餐增加植物蛋白。豆粒和豆浆、豆腐的含水量不同，要按端上桌的份量看。'
  if(inSet(n,'牛奶 原味酸奶 希腊酸奶'))return '在这一餐中提供乳蛋白和钙。比较不同产品时，按同一份量看蛋白质和糖的标示。'
  if(inSet(n,'椰蓉 椰浆 厚椰乳 黄油 奶油奶酪 淡奶油 食用油'))return '其中的脂肪提供能量；奶油、椰浆或油加入配方后，整份的能量取决于用量。'
  if(inSet(n,'花生 花生酱 白芝麻 熟白芝麻'))return '种仁或种子可带来脂肪、蛋白质和浓香，用作点缀或抹酱时留意分量。'
  if(inSet(n,'白砂糖 冰糖 糖粉 蔓越莓干 白桃汁 橙汁'))return '糖类会为点心或饮料提供能量；计算一杯或一份时要把实际用量和额外加糖一并考虑。'
  if(inSet(n,'食盐 豆豉 生抽 老抽 酱油 蚝油'))return '用于增添咸鲜味，同时增加钠；同一道菜同时使用多种咸味调料时可以合并考虑。'
  if(inSet(n,'海带 紫菜 即食海苔'))return '海藻是膳食中碘的可能来源，不同品种、干湿状态和调味方式差异很大，不宜换算为固定摄入量。'
  if(inSet(n,'红茶 茉莉花茶 桂花乌龙 乌龙茶 浓缩咖啡'))return '茶汤或咖啡液主要提供水分与风味；奶、糖、奶精的加入量决定成品饮料的许多营养差异。'
  if(inSet(n,'吉利丁粉 泡打粉 肉桂粉 白胡椒粉 料酒 小米椒 米醋 干辣椒 生姜 大蒜 小葱 葱 香醋 陈醋'))return '通常少量用于调味或改善质地，不能用这一小份代替一餐的主要食物。'
  if(group==='fruit')return '整果除提供水分和碳水化合物外，还保留果肉中的膳食纤维；做成汁与直接吃的组成不同。'
  if(group==='veg'||group==='fungi')return '作为配菜能丰富食物种类，并提供一定量的膳食纤维；实际摄入随份量和做法变化。'
  if(n==='蛋挞皮'||n==='油条')return '面粉与油脂一同提供能量，成品的脂肪与分量会随配方变化。'
  if(n==='可可粉')return '同样一勺，用无糖可可粉和加糖冲饮粉得到的糖、能量不同，可按包装区分。'
  return '用于丰富一餐的搭配；实际摄入以原料种类、食用份量和做法为准。'
}
function caution(n,group){
  if(n==='鸡蛋')return '含蛋类过敏原；生蛋液不和即食食材接触，蛋菜加热至熟。'
  if(n==='虾仁')return '属甲壳类过敏原，生熟分开处理，烹熟后食用。'
  if(inSet(n,'土豆'))return '明显发绿、发芽或有异常苦味的土豆不食用。'
  if(inSet(n,'四季豆 红豆'))return '充分烹调至熟透，不生吃或只做短时拌烫。'
  if(n==='毛豆')return '属于大豆，须煮熟后食用；对大豆过敏时避免。'
  if(n==='绿豆芽')return '芽菜不宜只靠漂洗，充分加热更稳妥。'
  if(inSet(n,'鸡胸肉 五花肉 猪肋排 排骨'))return '生肉及肉汁不要接触即食食材；用不同的砧板和盛具，彻底烹熟后食用。'
  if(n==='腊肠')return '腌制、风干不等于已经熟制。按包装标示充分加热，处理生制腊肠的刀板与即食食物分开。'
  if(inSet(n,'牛奶 原味酸奶 希腊酸奶 黄油 奶油奶酪 淡奶油'))return '含乳成分；需要避免牛奶过敏原时，不要把“无乳糖”当成无乳蛋白。开封后按标签保存。'
  if(inSet(n,'花生 花生酱'))return '含花生过敏原，取用时避免勺具与其他食材交叉接触。'
  if(inSet(n,'熟白芝麻 白芝麻'))return '含芝麻过敏原；共用研磨器或勺子时注意交叉接触。'
  if(n==='无糖豆浆')return '含大豆成分。生豆浆需彻底煮熟，买来的成品按标签区分即饮和需加热。'
  if(inSet(n,'豆腐 豆豉 熟黄豆粉'))return '含大豆成分，对大豆过敏者不要食用；按产品标签区分即食和需加热。'
  if(inSet(n,'生抽 老抽 酱油'))return '常含大豆，部分产品含小麦；有相应过敏时核对配料和过敏原标示。'
  if(inSet(n,'低筋面粉 蛋挞皮 面条'))return '不要试吃生面团或生面糊，按要求彻底加热。小麦制品还需留意小麦过敏原。'
  if(n==='糯米粉')return '生粉需要彻底烹熟，不要直接试吃生粉或未加热的糯米面团。'
  if(inSet(n,'银耳 黑木耳'))return '干品按需泡发，避免长时间室温浸泡；泡好后及时烹调，不食用有异味的。'
  if(inSet(n,'金针菇 香菇 白蘑菇'))return '选可追溯的栽培食用菌，按需清理、充分烹调；不要用照片来鉴定野生蘑菇。'
  if(inSet(n,'红茶 乌龙茶 茉莉花茶 桂花乌龙 浓缩咖啡 可可粉'))return '含咖啡因或相关成分，对此敏感时留意浓度、份量及一天里其他饮品。'
  if(n==='冰块'||n==='清水'||n==='热水')return '饮用、制冰都使用安全饮用水和清洁器具；热饮注意温度。'
  if(n==='蚝油')return '可能含牡蛎等配料，有相关过敏时应核对产品标签。'
  if(n==='西柚')return '部分药物的说明书要求避开西柚及其果汁；是否适用以药品说明书或药师意见为准。'
  if(n==='料酒') return '需要完全避酒时不使用料酒，加热不等同于酒精一定全部挥发。'
  if(n==='香椿芽')return '先清洗、焯水，再用于拌或炒，不把生芽直接当即食菜。'
  if(group==='veg'||group==='fruit')return '切配前在流动水下清洗，砧板与生肉分开；切开后不能久放室温。'
  if(inSet(n,'海带 紫菜 即食海苔'))return '调味型注意盐分；干、鲜、盐渍品不可直接按同重量互换。'
  if(n==='熟鹰嘴豆')return '确认是熟制可食产品；干豆必须另行浸泡煮熟，不能直接替代。'
  if(n==='吉利丁粉')return '属于动物来源；有素食等饮食要求时先检查配料、选择适合的替代品。'
  if(group==='bake'||group==='flavor'||group==='drink')return '按实物标签区分是否即食及开封保存要求；取用时保持器具清洁、干燥。'
  return '区分生料与即食成品，按包装或菜谱要求烹调；熟食剩余及时冷藏。'
}
export function describeFood(f){if(!f)return null;const meta=guideDescriptions[f.name]||{};const group=meta.group||f.group||'flavor';return {intro:meta.intro||f.intro||f.prep||'',group,groupLabel:groupName.get(group)||'其他',role:f.dietRole||role(f.name,group),caution:f.caution||caution(f.name,group),recipes:foodRecipes(f)}}
export function safeUrl(value){const s=String(value||'').trim();return /^https:\/\/[A-Za-z0-9](?:[A-Za-z0-9.-]+)(?:[\/?#][^\s]*)?$/.test(s)?s:''}
export function localPhoto(food){const p=food?.photo;return p&&typeof p.src==='string'&&/^\/static\/[\w/-]+\.(?:jpe?g|png|webp)$/i.test(p.src)?p:null}
