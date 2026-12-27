<template>
  <view class="page">
    <view class="heading">食光 AI 帮你选菜</view>
    <view class="card assistant-intro">
      <view class="row"><text class="title">食光助手</text><text class="status" :class="{ online: aiStatus.configured }">{{ statusLabel }}</text></view>
      <view class="copy">今天想吃什么口味？</view>
      <view class="meta">本次参考：{{ goalLabel }} · 冰箱 {{ stockCount + customCount }} 种食材<text v-if="profile.allergies?.length"> · 避开 {{ profile.allergies.length }} 种过敏食材</text></view>
      <view v-if="customCount" class="meta">想用自定义食材？试试在 AI 工作台提问。</view>
      <view v-if="trainingSummary || activitySummary" class="meta">{{ physicalSummary }}</view>
      <view v-if="foodSummary" class="meta">今天已记录：{{ foodSummary }}</view>
      <view v-if="aiStatus.configured" class="meta">推荐时会与 {{ aiStatus.provider }} 分享当餐需求、目标、训练和饮食摘要及候选菜谱。生成新做法还会用到冰箱食材和数量。</view>
    </view>
    <LeftoverChoice pair :date="date" :meal="meal"/>
    <view v-if="error" class="message">{{ error }} <button class="small" @click="refresh">重试</button></view>
    <template v-else>
      <view class="card">
        <view class="row"><text class="title">日期</text><picker mode="date" :value="date" @change="changeDate"><view class="small">{{ date }}　⌄</view></picker></view>
        <view class="section">餐次</view>
        <view class="chips"><button v-for="item in planMeals" :key="item.id" class="chip" :class="{ picked: meal === item.id }" @click="meal = item.id">{{ item.label }}</button></view>
        <view class="section">就餐人数</view>
        <view class="row"><button class="small" :disabled="servings <= 1" @click="servings--">−</button><text>{{ servings }} 人</text><button class="small" :disabled="servings >= 12" @click="servings++">＋</button></view>
        <view class="section">这餐的想法，可留空</view>
        <textarea v-model="requestText" class="field" maxlength="200" placeholder="例如想吃酸辣一点、用冰箱里的豆腐、今天练了力量" />
        <view class="chips examples"><button v-for="example in examples" :key="example" class="chip" @click="requestText = example">{{ example }}</button></view>
        <view class="section">口味</view>
        <view class="chips"><button v-for="item in tasteOptions" :key="item.id" class="chip" :class="{ picked: taste.includes(item.id) }" @click="toggleTaste(item.id)">{{ item.label }}</button></view>
        <view class="section">食材范围</view>
        <view class="chips">
          <button class="chip" :class="{ picked: pantryFirst }" @click="pantryFirst = true">优先用冰箱</button>
          <button class="chip" :class="{ picked: !pantryFirst }" @click="pantryFirst = false">允许采购更多</button>
        </view>
        <view class="meta">可用厨具 {{ profile.tools.length }} 件</view>
        <button class="primary" :disabled="busy" @click="recommend">{{ busy ? '正在找合适的菜…' : '给我推荐' }}</button>
        <button class="secondary" :disabled="busy || !aiStatus.configured || stockCount < 2" @click="createPantryDraft">AI 用冰箱搭配新做法</button>
        <view class="meta">{{ !aiStatus.configured ? '在“我的”中连接 AI，即可生成新做法。' : stockCount < 2 ? '再添些食材，至少需要两种。' : '生成后可编辑。' }}</view>
      </view>
      <view v-if="recommendError" class="message">{{ recommendError }}</view>
      <view v-if="draft" class="card suggestion" aria-live="polite">
        <view class="row"><text class="title">{{ draft.title }}</text><text class="status online">AI 做法草稿</text></view>
        <view class="meta">{{ draft.minutes }} 分钟 · {{ draft.servings }} 人份 · {{ draft.tools.map(item => item.name).join('、') }}</view>
        <view class="reasons"><view class="reasons-title">搭配理由</view><view v-for="line in draft.reasons" :key="line" class="reason-line">· {{ line }}</view></view>
        <view class="meta">食材：{{ draft.ingredients.map(item => item.name + ' ' + item.grams + ' 克').join('、') }}</view>
        <view class="section">参考做法</view>
        <view v-for="(step, index) in draft.steps" :key="index" class="reason-line">{{ index + 1 }}. {{ step }}</view>
        <view class="meta">这是一份可编辑草稿，实际烹饪前请核对食材、熟度与忌口。</view>
        <button class="secondary" :disabled="busy" @click="savePantryDraft">保存到我的菜谱并查看</button>
      </view>
      <view v-if="searched && !matches.length && !recommendError" class="message">{{ noResultHint }}</view>
      <view v-if="searched && matches.length" class="message" aria-live="polite">{{ resultExplanation }}</view>
      <view v-if="matches.length" class="section">适合这一餐</view>
      <view v-for="item in matches" :key="item.dish.id" class="card suggestion">
        <view class="row"><text class="title">{{ item.dish.title }}</text><text class="status" :class="{ online: item.source === 'AI 建议' }">{{ item.source }}</text></view>
        <view class="meta">{{ item.dish.minutes }} 分钟 · {{ item.servings || servings }} 人份 · {{ categoryLabel(item.category) }} · 匹配 {{ item.percent }}%</view>
        <view v-if="item.reasons?.length" class="reasons">
          <view class="reasons-title">{{ item.source === 'AI 建议' ? 'AI 选菜理由' : '推荐理由' }}</view>
          <view v-for="(line, index) in item.reasons" :key="index" class="reason-line">· {{ line }}</view>
        </view>
        <view v-else class="copy">{{ item.reason }}</view>
        <view class="meta">{{ item.pantryUsed?.length ? '用到冰箱里的：' + item.pantryUsed.join('、') : item.matched.length ? '库存够：' + item.matched.join('、') : '主要食材需要采购' }}</view>
        <view v-if="item.flavorTips?.length" class="flavor-tips">
          <view class="reasons-title">这餐的调味改法</view>
          <view v-for="(tip, index) in item.flavorTips" :key="index" class="reason-line">· {{ tip }}</view>
        </view>
        <view v-if="item.substitutes?.length" class="meta">替代搭配：{{ item.substitutes.join('、') }}</view>
        <view v-if="item.shortages?.length" class="meta">还需：{{ item.shortages.map(line => line.name + ' ' + line.grams + ' 克').join('、') }}</view>
        <view v-else-if="item.missing.length" class="meta">还缺：{{ item.missing.join('、') }}</view>
        <button class="secondary" @click="openDetail(item)">查看做法并安排到这一天</button>
      </view>
      <button class="small" @click="go('pantry')">更新冰箱食材</button>
      <button class="small" @click="go('goal')">调整饮食目标</button>
    </template>
  </view>
</template>
<script setup>
import { tasteProfile } from '../meal-advice'
import LeftoverChoice from '../components/LeftoverChoice.vue'
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { api, getProfile, go, library, saveAuthoredRecipe, selection } from '../kitchen'
import { withGuestCredential } from '../guest-plan'
import { ingredientNameKey, cookingInventory, stockForIngredient } from '../household'
import { effectiveGoal } from '../goal-periods'
import { getPlanEntries, isPlanDate, planMeals, todayDate } from '../meal-plan'
import { wellnessGoals } from '../wellness'
import { readRecipeFeedback } from '../progress'
import { foodGroupTotals, foodGroups, readWellness, trainingKinds } from '../wellness'

const date = ref(todayDate()), meal = ref('dinner'), servings = ref(2), requestText = ref('')
const examples = ['想喝汤', '想吃酸辣一点', '15分钟内做好']
const tasteOptions = [{ id: 'SPICY', label: '辣一点' }, { id: 'SOUR', label: '酸一点' }]
const taste = ref([]), pantryFirst = ref(true)
const profile = ref({ tools: [], avoid: [] }), stock = ref({}), goal = ref('BALANCE')
const customCount = ref(0)
const physical = ref(null), foodTotals = ref({})
const error = ref(''), recommendError = ref(''), busy = ref(false), searched = ref(false), matches = ref([])
const draft = ref(null)
const aiStatus = ref({ configured: false, provider: '规则推荐' }), statusLoaded = ref(false)
const goalLabel = computed(() => wellnessGoals.find(item => item.id === goal.value)?.label || '均衡饮食')
const stockCount = computed(() => Object.values(stock.value).filter(grams => grams > 0).length)
const trainingSummary = computed(() => {
  const kind = physical.value?.trainingKind || 'UNRECORDED'
  return kind === 'UNRECORDED' ? '' :
    '今天安排：' + (trainingKinds.find(item => item.id === kind)?.label || '未记录')
})
const activitySummary = computed(() => {
  const parts = []
  if (physical.value?.activityMinutes != null) parts.push('已活动 ' + physical.value.activityMinutes + ' 分钟')
  if (physical.value?.activityKcal != null) parts.push('手动记录运动消耗 ' + physical.value.activityKcal + ' 千卡')
  return parts.join(' · ')
})
const physicalSummary = computed(() => [trainingSummary.value, activitySummary.value].filter(Boolean).join(' · '))
const foodSummary = computed(() => foodGroups.filter(item => foodTotals.value[item.id] > 0)
  .map(item => item.label + ' ' + foodTotals.value[item.id] + ' 克').join(' · '))
const noResultHint = computed(() => pantryFirst.value && stockCount.value
  ? '按当前冰箱、厨具、忌口和口味没有合适的菜。可以改选「允许采购更多」，或补录可用厨具。'
  : '换个口味或厨具试试。')
const statusLabel = computed(() => !statusLoaded.value ? '正在检查 AI 状态' :
  aiStatus.value.configured ? `已配置 ${aiStatus.value.provider}` : '规则推荐模式')
const resultExplanation = computed(() => matches.value.some(item => item.source === 'AI 建议')
  ? 'AI 结合这餐的想法和你的记录挑选。'
  : aiStatus.value.configured
    ? '这次从本地菜谱中挑选。'
    : '按冰箱、偏好和忌口挑选。')
const categoryLabels = { READY_TO_COOK: '立即可做', EASY_SHOP: '简单补充', AI_FLEX: '灵活调整' }
const categoryLabel = category => categoryLabels[category] || ''

async function loadStatus() {
  try { aiStatus.value = await api('/ai/status') }
  catch { aiStatus.value = { configured: false, provider: '规则推荐' } }
  finally { statusLoaded.value = true }
}

function refresh() {
  try {
    profile.value = getProfile()
    const household = cookingInventory()
    stock.value = household.stock
    customCount.value = household.custom.filter(item => item.grams > 0).length
    goal.value = effectiveGoal(date.value)
    const day = readWellness().days[date.value]
    physical.value = day?.physical || null
    foodTotals.value = foodGroupTotals(day?.foods || [])
    if (!searched.value) servings.value = profile.value.servings
    error.value = ''
  } catch (e) { error.value = e.message }
}
function toggleTaste(id) {
  taste.value = taste.value.includes(id) ? taste.value.filter(item => item !== id) : [...taste.value, id]
}
function changeDate(event) {
  if (!isPlanDate(event.detail.value)) return
  date.value = event.detail.value
  searched.value = false
  matches.value = []
  draft.value = null
  refresh()
}
async function recommend() {
  if (busy.value) return
  busy.value = true
  searched.value = false
  matches.value = []
  draft.value = null
  recommendError.value = ''
  try {
    refresh()
    if (error.value) throw new Error(error.value)
    const { result: builtIn } = await withGuestCredential(true, token =>
      api('/ai/meal-suggestions', requestBody(), { headers: { Authorization: `Bearer ${token}` } }))
    matches.value = mergeAuthored(builtIn, requestText.value.trim(), cookingInventory())
    searched.value = true
  } catch (e) { recommendError.value = e.message }
  finally { busy.value = false }
}
function requestBody() {
    const recentRecipeIds = getPlanEntries().filter(entry => entry.date <= date.value)
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12)
      .map(entry => entry.detail.dish.id).filter(id => id > 0)
    const feedback = readRecipeFeedback()
    return {
      servings: servings.value,
      tools: profile.value.tools,
      avoid: profile.value.avoid,
      stockGrams: stock.value,
      requestText: meal.value === 'breakfast' ? ('早餐 ' + requestText.value.trim()).trim() : requestText.value.trim(),
      goal: goal.value,
      recentRecipeIds,
      likedIngredients: tasteProfile(profile.value).likes,
      dislikedIngredients: profile.value.dislikes,
      priorityIngredients: [...new Set([...(selection().priorityIngredients || []),...cookingInventory().priority])].slice(0,100),
      taste: taste.value,
      pantryFirst: pantryFirst.value,
      trainingKind: physical.value?.trainingKind || 'UNRECORDED',
      activityMinutes: physical.value?.activityMinutes ?? null,
      activityKcal: physical.value?.activityKcal ?? null,
      todayFoodGrams: foodTotals.value,
      dislikedRecipeIds: feedback.filter(row => row.rating === 'dislike' && row.dishId > 0).map(row => row.dishId),
    }
}
async function createPantryDraft() {
  if (busy.value) return
  busy.value = true
  draft.value = null
  recommendError.value = ''
  try {
    refresh()
    if (error.value) throw new Error(error.value)
    draft.value = await api('/ai/pantry-draft', requestBody())
  } catch (e) { recommendError.value = '暂时无法生成新做法，请核对冰箱库存和厨具后重试。' }
  finally { busy.value = false }
}
async function savePantryDraft() {
  if (!draft.value || busy.value) return
  busy.value = true
  recommendError.value = ''
  try {
    const catalog = await api('/catalog')
    const entry = saveAuthoredRecipe({ ...draft.value,
      tools: draft.value.tools.map(item => item.id), tutorial: { url: '', platform: '', author: '' },
    }, catalog)
    go('detail?key=' + encodeURIComponent(entry.key) + '&planDate=' + date.value + '&planMeal=' + meal.value)
  } catch (e) { recommendError.value = e.message }
  finally { busy.value = false }
}
function mergeAuthored(builtIn, text, household) {
  const noSoup = ['不想喝汤', '不喝汤', '不要汤', '不想吃汤'].some(word => text.includes(word))
  const wantsSoup = text.includes('汤') && !noSoup
  const dislikedRecipes = new Set(readRecipeFeedback().filter(row => row.rating === 'dislike').map(row => row.dishId))
  const authored = library().custom.filter(entry => entry.authored).flatMap(entry => {
    const detail = entry.detail
    if (dislikedRecipes.has(detail.dish.id) || (noSoup && detail.dish.title.includes('汤')) ||
        (wantsSoup && !detail.dish.title.includes('汤')) ||
        (taste.value.includes('SPICY') && !detail.dish.title.includes('辣')) ||
        (taste.value.includes('SOUR') && !detail.dish.title.includes('酸')) ||
        detail.tools.some(tool => !profile.value.tools.includes(tool.id)) ||
        detail.ingredients.some(line => profile.value.avoid.includes(household.customLinks?.[line.id]?.id ?? line.id) ||
          ['不吃', '不要', '不能吃', '不放', '不加'].some(word => text.includes(word + line.name)) ||
          text.includes(line.name + '过敏'))) return []
    const matched = [], missing = [], shortages = []
    for (const line of detail.ingredients) {
      const available = stockForIngredient(household, line.id) ||
        (typeof line.id === 'string'
          ? household.custom.find(item => ingredientNameKey(item.name) === ingredientNameKey(line.name))?.grams || 0
          : 0)
      const deficit = Math.max(0, line.grams - available)
      if (deficit) { missing.push(line.name); shortages.push({ id: line.id, name: line.name, grams: deficit }) }
      else matched.push(line.name)
    }
    if (pantryFirst.value && stockCount.value && !detail.ingredients.some(line =>
      stockForIngredient(household, line.id) > 0)) return []
    const requested = text && (text.includes(detail.dish.title) ||
      detail.ingredients.some(line => text.includes(line.name)) ||
      (wantsSoup && detail.dish.title.includes('汤')))
    const percent = Math.round(100 * matched.length / detail.ingredients.length)
    const reasons = shortages.length
      ? ['按所选人数，还需补充' + shortages.map(line => line.name).join('、')]
      : ['按所选人数，现有食材够做这道菜']
    if (requested) reasons.push('符合这餐想吃的内容')
    if (detail.dish.minutes <= 20) reasons.push('约 ' + detail.dish.minutes + ' 分钟就能做好')
    const category = shortages.length === 0 ? 'READY_TO_COOK'
      : shortages.length <= 1 ? 'EASY_SHOP' : 'AI_FLEX'
    return [{ dish: detail.dish, servings: detail.servings, matched, missing, shortages, percent, reasons, category,
      reason: reasons.join('；') + '。',
      source: '我的菜谱', customKey: entry.key, requested: Boolean(requested) }]
  })
  if (builtIn.some(item => item.source === 'AI 建议')) {
    return [...authored.filter(item => item.requested), ...builtIn, ...authored.filter(item => !item.requested)].slice(0, 3)
  }
  return [...authored, ...builtIn].sort((a, b) =>
    Number(Boolean(b.requested)) - Number(Boolean(a.requested)) ||
    a.shortages.length - b.shortages.length ||
    b.percent - a.percent).slice(0, 3)
}
function openDetail(item) {
  const flavor = item.flavorTips?.length && !item.customKey
    ? '&flavorTips=' + encodeURIComponent(JSON.stringify(item.flavorTips)) +
      '&flavorExtras=' + encodeURIComponent(JSON.stringify(item.flavorExtras || [])) : ''
  go('detail?' + (item.customKey ? 'key=' + encodeURIComponent(item.customKey) :
    'id=' + item.dish.id + '&servings=' + servings.value) +
    '&planDate=' + date.value + '&planMeal=' + meal.value + flavor)
}
onLoad(params => {
  if (isPlanDate(params?.date)) date.value = params.date
  if (planMeals.some(item => item.id === params?.meal)) meal.value = params.meal
  refresh()
})
onShow(() => { refresh(); loadStatus() })
</script>
<style scoped>
.field { width: 100%; box-sizing: border-box; min-height: 130rpx; margin: 12rpx 0; padding: 16rpx; border-radius: 12rpx; background: #fff6e9 }
.suggestion { margin-bottom: 18rpx }
.assistant-intro { margin: 24rpx 0; background: #fbf2e8 }
.status { flex: none; padding: 5rpx 13rpx; border-radius: 20rpx; background: #f7e9d8; color: #655434; font-size: 23rpx }
.status.online { background: #f2e5d5; color: #4b3a32 }
.examples { margin: 10rpx 0 20rpx }
.reasons { margin: 12rpx 0; padding: 16rpx 18rpx; border-radius: 12rpx; background: #fbf2e8 }
.flavor-tips { margin: 12rpx 0; padding: 16rpx 18rpx; border-radius: 12rpx; background: #fff0df }
.reasons-title { color: #4b3a32; font-size: 26rpx; font-weight: 650; margin-bottom: 6rpx }
.reason-line { color: #4b3a32; font-size: 25rpx; line-height: 1.6 }
</style>
