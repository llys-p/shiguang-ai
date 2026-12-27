import { getCookingGuide, lookupCookingNotes } from './cookbook-guide'
import { generateRecipe } from './recipe-studio'
import { api } from './kitchen'
import { atlasRow } from './atlas-recipes'
import guideRows from './cookbook-guides.json'

/** A direct creation command; no generation on greetings, explanations, links or vague recommendations. */
export function explicitDraftQuery(raw) {
  const s = String(raw || '').trim().replace(/[。！？!?]+$/u,'').trim()
  if (!s || s.length > 120 || /(?:别|不要|无需|不用|不能|不想|不需要)(?:给我|帮我|再)?(?:生成|创作|定制|设计)|https?:\/\/|@/.test(s)) return ''
  const lead = /^(?:(?:小光|请|帮我|给我|麻烦你|能否|能不能|可以|你|我想让你|我想要|我想|，|,|\s))*?(?:现做|现编|新编|生成|创作|定制|设计|原创)\s*(?:一(?:道|份|个|款)|一道全新|一个新的)?\s*(.+?)$/u.exec(s)
  const suffix = /^(?:请)?(?:给我|帮我|我想要|来)(?:一(?:份|道|个|款))?(.{2,70}?)(?:的)?(?:详细|完整|原创)?(?:菜谱|食谱|配方)$/u.exec(s)
  let body = (lead?.[1] || suffix?.[1] || '').trim()
  body = body.replace(/^(?:菜谱|食谱|配方)\s*[:：，,]\s*/u,'').replace(/(?:的)?(?:详细|完整|家常|原创)?(?:菜谱|食谱|配方)$/u,'').trim()
  if (!body || body.length < 2 || /^(?:新的?|原创|详细|完整|好吃的|健康的|菜谱|食谱|配方|菜|新菜|一道菜)$/.test(body)) return ''
  // "生成学习计划/设计旅游路线" is ordinary conversation, not a dish order.
  const culinary = /菜谱|食谱|配方|下酒菜|凉菜|热菜|饮品|甜品|蛋糕|布丁|奶茶|咖啡|蛋挞|披萨|吐司|果汁|酸奶|煲|煎|炒|炖|烤|焖|蒸|卤|烘|拌|烩|煮|炸|羹|汤|饭|粥|面|饼|饺|馄饨|粉|米线|藕|鸡|鱼|肉|虾|豆腐|蔬菜|土豆|贝果|司康|甘露|拿铁|绝弦|汉堡|三明治/.test(s)
  if (!culinary || /(?:学习|工作|软件|旅行|旅游|减肥|健身|职业|科研)(?:计划|报告|路线|行程|时间表)|(?:生成|设计)(?:代码|课件|游戏|软件|图片|头像|海报|文案|论文|歌曲)/.test(s)) return ''
  return body
}

/** Pass culinary constraints only, not the profile, role tokens, dietary diary or other private context. */
export function generationContext(context = {}) {
  const data = {}
  for (const key of ['servings','goal','budget','tools','avoid','dislikedIngredients','stockGrams','customStock']) {
    if (context[key] != null) data[key] = context[key]
  }
  return data
}

export async function composeKitchenDraft(query, context, raw = '') {
  let recipe
  try { recipe = await generateRecipe(String(query).slice(0,120),context?.servings || 2,generationContext(context)) }
  catch(e) {
    if(e?.statusCode===503||e?.statusCode===401) {
      const existing=await existingKitchenDraft(query,raw,context)
      if(existing)return existing
    }
    throw e
  }
  if (!recipe || typeof recipe.title !== 'string' || !Array.isArray(recipe.steps) || !recipe.steps.length) throw new Error('这次没有取得完整做法，请重试。')
  const note = recipe.sourceUrl
    ? '这是为你整理的菜谱草案。参考教程、用料和完整做法都在卡片里，不用先保存。'
    : '这是小光生成的菜谱草案，不是网上的原配方。先看用料、火候和做法，合适再保存。'
  return [{type:'text',content:note},{type:'recipe_draft',draft:recipe}]
}

export function kitchenGenerationFailure(error) {
  if (error?.statusCode === 503 || error?.statusCode === 401) return '目前没有可用的 AI 连接。这道新菜还没生成；可以到「我的 → API 设置」连接后再试，或先逛美食广场看已有做法。'
  const short = String(error?.message || '').replace(/[\r\n]+/g,' ').slice(0,110)
  return '这道新菜还没生成。' + (short || '稍后可以再试试。')
}

/** Enhance a route's verified data only; keep IDs, proposals, nutrition, source and write confirmations intact. */
export function kitchenContextBlocks(result, blocks, question) {
  if (!Array.isArray(blocks) || !result || !question) return blocks
  const q = String(question)
  const kind = String(result.responseType || '').toLowerCase()
  const wantsTechnique = /怎么|怎样|如何|为什么|为何|失败|补救|老是|总是|老了|出水|易错|怎么判断|火候|窍门|小技巧|做法|步骤|粘锅|手法|教我做|没做好|黏锅/.test(q)
  if (!wantsTechnique || !/^(?:conversation|clarification|cooking_guidance|single_recipe|ambiguous)?$/.test(kind) ||
       blocks.some(b=>['recipe_draft','recipe_discovery','action_confirmation','nutrition_summary','meal_plan_preview'].includes(b?.type))) return blocks
  const card=blocks.flatMap(b=>Array.isArray(b?.recipes)?b.recipes:[]).find(r=>r?.title && (q.includes(r.title)||kind==='single_recipe'))
  if (card && /具体|完整|详细|做法|怎么做|步骤|教我做/.test(q)) {
    const g=getCookingGuide({id:card.id,title:card.title})
    if (g?.steps?.length && result.source!=='AI') {
      return [...blocks,{type:'text',content:'灶边做法 · '+card.title+'\n'+g.steps.map((s,i)=>(i+1)+'．'+s).join('\n')}]
    }
  }
  const hits = lookupCookingNotes(q,1)
  if (!hits?.length) return blocks
  const h=hits[0]
  if (result.source==='AI') {
    const refs=(h.sourceLinks||[]).slice(0,2)
    if (!refs.length) return blocks
    return [...blocks,{type:'cookbook_reading',title:h.title,refs}]
  }
  const others=blocks.filter(b=>b.type!=='text')
  return [{type:'text',content:h.summary+(h.check?'\n\n看这个信号：'+h.check:'')},...others,...(h.sourceLinks?.length?[{type:'cookbook_reading',title:h.title,refs:h.sourceLinks.slice(0,2)}]:[])]
}

// Preserve the culinary facts of a visible draft for follow-up questions. Never serialize its
// picture, URL, role/private saved receipt, wearable data or full unbounded model response.
const cleanLine=(x,n)=>String(x??'').replace(/[\r\n]+/g,' ').trim().slice(0,n)
export function kitchenHistoryTurn(message, question='') {
  const role=message?.role==='user'?'user':'assistant'
  const original=message?.content || (message?.blocks||[]).filter(b=>b?.type==='text').map(b=>b.content).join('\n')
  const d=role==='assistant'?(message?.blocks||[]).find(b=>b?.type==='recipe_draft')?.draft:null
  const related=/这道|刚才|上道|刚刚|上次|这份|那道|这一步|第.{1,3}步|少油|少盐|食材|用量|用什么|替换|代替|改成|做法|火候|焖|炒|烤|蒸|煎|出锅|调味|凉拌|不放|没有.+怎么办|多少克/.test(question)
  if(!related||!d?.title||!Array.isArray(d.steps)) return {role,content:cleanLine(original,1000)}
  const names=(d.ingredients||[]).slice(0,14).map(it=>typeof it==='string'?cleanLine(it,22):cleanLine(it?.name,18)+(Number.isFinite(it?.grams)?' '+it.grams+'g':'')).filter(Boolean).join('、')
  const steps=d.steps.slice(0,14).map((s,i)=>(i+1)+'．'+cleanLine(s,46)).join('；')
  const parts=['上轮卡片（已向用户展示的临时菜谱）',cleanLine(d.title,50)+(d.servings?'，'+cleanLine(d.servings,4)+'人份':''),names?'用料：'+names:'',steps?'原步骤：'+steps:'']
  return {role,content:parts.filter(Boolean).join('\n').slice(0,1000)}
}

export function kitchenReplySource(blocks) {
  return blocks?.some(b=>b?.type==='recipe_draft' && b.draft?.xgLocalRecipeId) ? 'RULE_FALLBACK':'AI'
}
function exactTitle(s) { return String(s||'').normalize('NFKC').replace(/\s+/g,'') }
function explicitUnrestrictedRecipe(raw,title,context={}) {
  const t=exactTitle(title), q=exactTitle(raw).replace(/[。！？!?]+$/u,'').replace(/^小光[，,：:]?/u,'').replace(/^(?:请|麻烦你)/u,'')
  if (!t || /(?:过敏|忌口|改成|替换|不要|不用|不放|只用|减脂|增肌|低脂|少油|少盐|预算|价格|便宜|分钟|儿童|宝宝|孕妇|新手|不知道|可能|不确定|是不是|有没有|怎么才能|不想|不能|适合|原创|复刻官方)/u.test(q)) return false
  if ((context.avoid||[]).length || (context.dislikedIngredients||[]).length || /过敏|忌口|不喜欢|不能吃|不吃|禁忌|不宜/.test(context.habits||'')||
      (context.memories||[]).some(row=>/过敏|忌口|不能吃|不吃|禁忌|不宜/.test(row?.content||''))) return false
  if (exactTitle(explicitDraftQuery(q))===t) return true
  const variants=['教我做','教我怎么做','帮我做','我想吃','今天想吃','今晚想吃','想吃','要吃','给我']
  return q===t+'怎么做'||q===t+'的做法'||variants.some(v=>q===v+t||q===v+'一道'+t)
}
export async function existingKitchenDraft(query, raw, context={}) {
  const title=exactTitle(query)
  if (!explicitUnrestrictedRecipe(raw,title,context)) return null
  const candidates=guideRows.filter(r=>exactTitle(r[1])===title)
  if(candidates.length!==1) return null
  const [id,exact]=candidates[0];const a=atlasRow(id)
  // Preserve source recipe portion / batch unit. Never invent or convert a non-weight measure.
  const n=a?(a.batch?1:(Number(a.servings)||1)):Number(context.servings)||2
  if(!Number.isSafeInteger(n)||n<1||n>12)return null
  let detail
  try { detail=await api('/recipes/'+id+'?servings='+n) } catch { return null }
  if(!detail?.dish || detail.dish.id!==id || detail.dish.title!==exact || !Array.isArray(detail.ingredients) || !detail.ingredients.length)return null
  const guide=getCookingGuide(detail)
  if(!guide?.steps?.length||guide.steps.length<4)return null
  const ingredients=detail.ingredients.map(i=>({id:i.id,name:i.name,grams:i.measured===false?null:i.grams,amountText:i.amountText||null}))
  if(ingredients.some(i=>!i.name||(!i.amountText&&(!Number.isFinite(i.grams)||i.grams<0))))return null
  const draft={xgLocalRecipeId:id,id,title:detail.dish.title,servings:Number(detail.servings)||n,batchText:detail.batchText||'',intro:detail.dish.intro||'',prepMinutes:0,cookMinutes:Number(detail.dish.minutes)||0,ingredients,steps:guide.steps,mistakes:guide.tips,source:'BUILTIN_EXISTING',sourceUrl:detail.tutorial?.url||null,sourceCredit:detail.tutorial?.author||null}
  return [{type:'text',content:'AI 暂未连接，不能为你生成新配方。美食广场已有这道同名菜，先给你原有配料、整理后的详细做法和配图（不是新生成、也没有根据你的目标改配方）。'},{type:'recipe_draft',draft},...(guide.sourceLinks?.length?[{type:'cookbook_reading',title:'这道菜的编辑参考',refs:guide.sourceLinks.slice(0,2)}]:[])]
}
