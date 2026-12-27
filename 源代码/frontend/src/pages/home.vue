<template>
  <view class="page journal sg-home">
    <view class="hero cover">
      <image class="hero-food" src="/static/recipe-images/8.jpg" mode="aspectFill" />
      <view class="hero-shade" />
      <view class="date-stamp">{{ today.slice(5,7) }} 月 {{ today.slice(8) }} 日</view>
      <view class="hello">{{ greeting }}<view class="wish">今天也要好好吃饭。</view></view>
      <view class="row role-line">
        <button class="plain switch" @click="go('personal')">当前角色：{{ role.name }} ﹀</button>
        <button class="plain goal" @click="go('goal')">{{ goalLabel }} ›</button>
      </view>
    </view>

    <view v-if="error" class="message">{{ error }}<button class="small retry" @click="refresh">重试</button></view>

    <!-- #ifdef H5 -->
    <section v-if="desktop" class="sg-today-actions" aria-label="今天从这里开始">
      <div class="sg-board-heading"><h2>今天从这里开始</h2><span>把食材、计划和目标串起来</span></div>
      <div class="sg-action-grid">
        <button class="sg-action-tile" @click="startFromPantry">
          <span class="sg-tile-icon">🥬</span><span class="sg-tile-copy"><strong>冰箱里有什么</strong>
          <span v-if="desktopPantry">{{ desktopPantry.count }} 种食材<span v-if="desktopPantry.due.length"> · {{ desktopPantry.due.length }} 种需核对日期</span></span><span v-else>打开库存查看</span></span><span class="sg-tile-arrow">›</span>
        </button>
        <button class="sg-action-tile" @click="openPlan">
          <span class="sg-tile-icon">📅</span><span class="sg-tile-copy"><strong>安排今天的饮食</strong>
          <span v-if="error || pending">打开今日计划</span><span v-else-if="unfinishedMeals">{{ unfinishedMeals }} 餐待安排</span><span v-else>三餐已有安排或记录</span></span><span class="sg-tile-arrow">›</span>
        </button>
        <button class="sg-action-tile" @click="askTodayAi">
          <span class="sg-tile-icon sg-tile-ai">✦</span><span class="sg-tile-copy"><strong>让 AI 推荐下一餐</strong><span>结合今日目标、库存与运动</span></span><span class="sg-tile-arrow">›</span>
        </button>
      </div>
      <div v-if="desktopPantry?.due.length" class="sg-today-due"><strong>先检查日期</strong><span>{{ desktopPantry.due.slice(0,4).map(item=>item.name + ' · ' + item.status).join('；') }}<template v-if="desktopPantry.due.length > 4"> 等</template></span><button @click="startFromPantry('due')">查看冰箱 ›</button></div>
    </section>
    <!-- #endif -->
    <view class="card energy-card">
      <view class="row card-head">
        <text class="section first">今日能量</text>
        <button v-if="energy?.reeKcal || actualNutrition || plannedNutrition" class="plain info" :aria-expanded="showDetails" @click="showDetails = !showDetails">
          {{ showDetails ? '收起详情 ↑' : '营养详情 ⓘ' }}
        </button>
      </view>
      <template v-if="energy?.status === 'READY'">
        <view class="metrics energy-metrics">
          <view><view class="meta">每日预计消耗</view><text class="metric">{{ energy.tdeeKcal }}</text> kcal</view>
          <view><view class="meta">今日摄入目标</view><text class="metric">{{ energy.targetKcal }}</text> kcal</view>
        </view>
        <view v-for="note in warnings" :key="note" class="message">{{ note }}</view>
      </template>
      <view v-else-if="energy?.status === 'UNSUPPORTED'" class="message">{{ energy.notes[0] }}</view>
      <view v-else-if="energy?.status === 'RANGE_ONLY'" class="meta">每日预计消耗 {{ energy.tdeeLowKcal }}–{{ energy.tdeeHighKcal }} kcal</view>
      <view v-else-if="pending" class="meta">正在更新…</view>
      <button v-if="energy && energy.status !== 'READY'" class="setup" @click="go('profile')">
        {{ energy.status === 'UNSUPPORTED' ? '核对身体档案' : '完善身体档案，查看每日目标' }} ›
      </button>
      <view v-if="actualNutrition?.listedItems" class="intake">
        <view v-if="actualNutrition.complete">
          {{ diary.foodLogComplete ? '今日实际摄入' : '今日已记录部分' }}：{{ actualNutrition.total.kcal }} kcal <text class="meta">估算</text>
        </view>
        <template v-else>
          <view v-if="actualNutrition.coveredItems">已知摄入约 {{ actualNutrition.knownOnly.kcal }} kcal</view>
          <button class="plain info" @click="showDetails = true">还有 {{ actualNutrition.listedItems - actualNutrition.coveredItems }} 项待补充营养信息 ›</button>
        </template>
      </view>
      <view v-else-if="energy?.status === 'READY'" class="intake meta">今天还没记录饮食</view>
      <view v-if="energy?.status === 'READY' && actualNutrition?.complete" class="nutrition-progress">
        <view v-for="(item, index) in nutrients" :key="item.key" class="nutrient-row">
          <view class="row"><text>{{ item.label }}</text><text>{{ actualNutrition.total[item.key] }} / {{ item.target }} g</text></view>
          <progress :percent="Math.min(100, Math.round(actualNutrition.total[item.key] / item.target * 100))" :activeColor="['#418563','#d79143','#c47357','#7199a5'][index]" backgroundColor="#f2efe7" />
        </view>
      </view>
      <view v-if="showDetails" class="details">
        <view v-if="energy?.targetKcal" class="detail-title">每日营养目标</view>
        <view v-if="energy?.targetKcal" class="meta">{{ nutrientSummary }}</view>
        <view v-if="actualNutrition?.listedItems" class="meta">
          实际记录 · {{ actualNutrition.coveredItems }}/{{ actualNutrition.listedItems }} 项有成分数据
        </view>
        <view v-for="item in actualNutrition?.missing || []" :key="item" class="meta">{{ item }}</view>
        <view v-if="plannedNutrition?.listedItems" class="meta">
          计划摄入 · {{ plannedNutrition.complete ? '每人约 ' + plannedNutrition.total.kcal + ' kcal' : plannedNutrition.coveredItems + '/' + plannedNutrition.listedItems + ' 道菜有成分数据' }}
        </view>
        <view v-if="diary.foods?.length" class="meta">手动记录 {{ diary.foods.length }} 项 · 共 {{ recordedGrams }} 克</view>
        <view v-if="actualNutrition?.listedItems" class="meta">食物成分参考 USDA，按记录份量估算。</view>
        <button v-if="actualNutrition?.listedItems" class="plain info" @click="go('record?date=' + today)">查看饮食记录 ›</button>
        <template v-if="energy?.reeKcal">
          <view class="detail-title">计算依据</view>
          <view class="meta">静息消耗约 {{ energy.reeKcal }} kcal／日 · {{ energy.activityBasis }}</view>
          <view v-for="note in energy.notes" :key="note" class="meta">{{ note }}</view>
          <view v-for="source in energy.sources" :key="source" class="meta source" selectable>{{ source }}</view>
        </template>
        <button v-if="energy?.status === 'READY'" class="plain info" @click="go('profile')">编辑身体档案 ›</button>
      </view>
    </view>

    <view class="card today-card">
      <view class="row card-head"><text class="section first">今天的三餐</text><text v-if="plannedToday" class="meta">{{ todayDone }}/{{ plannedToday }} 已吃</text><text v-else class="meta">还没安排</text></view>
      <view v-for="meal in mealRows" :key="meal.id" class="meal-row" @click="openPlan">
        <image v-if="meal.photo" class="meal-photo" :src="meal.photo.src" mode="aspectFill" lazy-load />
        <view class="meal-main">
          <text class="meal-name">{{ meal.label }}</text>
          <text v-if="meal.detail" class="meta">{{ meal.detail }}</text>
        </view>
        <view class="meal-status" :class="{ done: meal.status === '已记录', planned: meal.status !== '待安排' }">{{ meal.status }}</view>
      </view>
      <view class="row links">
        <button class="small" @click.stop="openPlan">安排三餐</button>
        <button class="small action" @click.stop="go('record?date=' + today)">记录今天吃了什么</button>
      </view>
    </view>
    <LeftoverChoice pair />
    <button v-if="tip" class="setup" @click="useTip">{{ tip.text }} ›</button>
    <button class="next-meal" @click="askTodayAi">
      <text>✦　问 AI 下一餐怎么吃</text><text>›</text>
    </button>
    <view class="card body-card">
      <view class="row card-head">
        <text class="section first">今日身体状态</text>
        <button class="plain info" @click="go('trends')">身体趋势 ›</button>
      </view>
      <button class="plain physical row" @click="go('record?date=' + today + '&tab=body')">
        <text>{{ physicalSummary }}</text><text>›</text>
      </button>
    </view>
  </view>
  <!-- #ifdef MP-WEIXIN -->
  <MpPrimaryNav active="home" />
  <!-- #endif -->
  <GlobalAiAssistant page="home" />
</template>
<script setup>
import LeftoverChoice from '../components/LeftoverChoice.vue'
// #ifdef MP-WEIXIN
import MpPrimaryNav from '../components/MpPrimaryNav.vue'
// #endif
import GlobalAiAssistant from '../components/GlobalAiAssistant.vue'
import { computed, ref } from 'vue'
// #ifdef H5
import { inventoryOverview, useDesktopWorkspace } from '../desktop-context'
// #endif
import { onShow } from '@dcloudio/uni-app'
import { readHousehold, stockSignals, shoppingNeeds } from '../household'
import { getProfile, go } from '../kitchen'
import { recipePhoto } from '../recipe-photos'
import { effectiveGoal } from '../goal-periods'
import { shiftPlanDate, getPlanEntries, planMeals, planNutritionFood, todayDate } from '../meal-plan'
import { roleStorageKey } from '../roles'
import { readRecipeFeedback, readActualMeals } from '../progress'
import { currentRole } from '../roles'
import { readWellness, wellnessGoals } from '../wellness'
import { estimateCurrentEnergy, nutritionSummary, actualFoods } from '../energy'

const today = ref(todayDate())
const showDetails = ref(false)
const pending = ref(true)
let refreshVersion = 0
const role = ref(currentRole())
const goal = ref('BALANCE')
const entries = ref([])
const eaten = ref([])
const diary = ref({})
const error = ref('')
const energy = ref(null), actualNutrition = ref(null), plannedNutrition = ref(null)
const nutrients = computed(() => energy.value ? [
  { key: 'protein', label: '蛋白质', target: energy.value.proteinGrams },
  { key: 'carbs', label: '碳水', target: energy.value.carbGrams },
  { key: 'fat', label: '脂肪', target: energy.value.fatGrams },
  { key: 'fiber', label: '膳食纤维', target: energy.value.fiberGrams },
] : [])

const nutrientSummary = computed(() => nutrients.value.map(item => item.label + ' ' + item.target + ' g').join(' · '))
const warnings = computed(() => (energy.value?.notes || []).filter(note => note.includes('需人工核对')))
const greeting = computed(() => {
  const hour = new Date().getHours()
  const word = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  return word
})
const goalLabel = computed(() => wellnessGoals.find((item) => item.id === goal.value)?.label || '')
const todayEntries = computed(() => entries.value.filter((entry) => entry.date === today.value))
const mealRows = computed(() => planMeals.map((meal) => {
  const rows = todayEntries.value.filter((entry) => entry.meal === meal.id)
  const eatenRows = rows.filter((entry) => eaten.value.some((row) => row.key === entry.key))
  const diaryRows = (diary.value.foods || []).filter((food) => food.meal === meal.id)
  let status = '待安排'
  if (rows.length) {
    if (eatenRows.length === rows.length) status = '已记录'
    else status = eatenRows.length ? '部分已吃' : '已安排'
  } else if (diaryRows.length) status = '已记录'
  const detail = rows.length
    ? rows.map((entry) => entry.detail.dish.title).join('、')
    : diaryRows.length ? diaryRows.map((food) => food.name).join('、') : ''
  return { id: meal.id, label: meal.label, status, detail, photo: rows.length ? recipePhoto(rows[0].detail.dish.id, rows[0].detail.dish.title) : null }
}))
const plannedToday = computed(() => todayEntries.value.length)
const todayDone = computed(() => todayEntries.value.filter((entry) => eaten.value.some((row) => row.key === entry.key)).length)
const recordedGrams = computed(() => (diary.value.foods || []).reduce((total, food) => total + Number(food.grams || 0), 0))
const physicalSummary = computed(() => {
  const physical = diary.value.physical || {}
  const kinds = { REST: '休息日', STRENGTH: '力量训练', CARDIO: '有氧训练', MIXED: '混合训练' }
  const parts = []
  if (physical.weight != null) parts.push(physical.weight + ' kg')
  if (physical.steps != null) parts.push(physical.steps + ' 步')
  if (kinds[physical.trainingKind]) parts.push(kinds[physical.trainingKind])
  if (Number.isFinite(physical.activityMinutes)) parts.push('活动 ' + physical.activityMinutes + ' 分钟')
  if (Number.isFinite(physical.activityKcal)) parts.push('手动记录消耗 ' + physical.activityKcal + ' 千卡')
  return parts.join(' · ') || '记录体重、步数或运动'
})

function openPlan() {
  try { uni.setStorageSync('sg.pendingPlanDate', today.value) } catch { /* 计划页仍可从本周开始 */ }
  go('plan')
}
// #ifdef H5
const desktop = useDesktopWorkspace()
const desktopPantry = ref(null)
const unfinishedMeals = computed(() => mealRows.value.filter(meal=>meal.status==='待安排').length)
function startFromPantry(mode) {
  if (mode === 'due') uni.setStorageSync('sg.desktopPantryView', 'due')
  else uni.setStorageSync('sg.desktopPantryView', 'all')
  go('pantry')
}
// #endif
const tip = ref(null)
function nextTip() {
  const household = readHousehold(), profile = getProfile()
  const blocked = new Set([...profile.exclusions,...profile.allergies])
  const due = stockSignals(household).priority.filter(id=>!blocked.has(id)).map(id=>household.storage[id].name).slice(0,3)
  if (due.length) return {text:due.join('、')+' 快到期了，看看怎么搭配', prompt:'优先消耗临近到期的'+due.join('、')+'，结合忌口和库存推荐下一餐。'}
  const pending = todayEntries.value.filter(entry=>!eaten.value.some(row=>row.key===entry.key))
  const gaps = shoppingNeeds(pending,household).filter(row=>row.buy>0 && !blocked.has(row.id))
  if (gaps.length) return {text:'今天的计划还缺 '+gaps.length+' 种食材，去核对',shop:true}
  if (uni.getStorageSync(roleStorageKey('tastePaused'))) return
  const feedback = readRecipeFeedback()
  const since = shiftPlanDate(today.value,-6)
  const recent = eaten.value.filter(row=>row.date>=since && row.date<=today.value)
  const repeated = recent.find(row=>recent.filter(r=>r.dishId===row.dishId).length>=2)
  if (repeated) {
    const liked = feedback.some(row=>row.dishId===repeated.dishId && row.rating==='like')
    return {text:'最近几次都吃了'+repeated.title+'，换道菜试试',prompt:'最近吃过多次'+repeated.title+'，'+(liked?'我喜欢它的口味，推荐类似的其他菜。':'请换一道不同的菜。')+'结合库存，避开忌口。'}
  }
}
function useTip() {
  if (tip.value.shop) return go('pantry?week='+today.value)
  uni.setStorageSync('sg.aiHandoff',tip.value.prompt)
  go('ai-workbench')
}
function askTodayAi() {
  try { uni.setStorageSync('sg.aiHandoff', '结合我今天的饮食、运动和冰箱里的食材，推荐下一餐。') }
  catch { /* 工作台仍可手动提问 */ }
  go('ai-workbench')
}
async function refresh() {
  const version = ++refreshVersion
  pending.value = true
  // #ifdef H5
  try { desktopPantry.value = inventoryOverview(readHousehold()) } catch { desktopPantry.value=null }
  // #endif
  error.value = ''
  today.value = todayDate()
  energy.value = actualNutrition.value = plannedNutrition.value = null
  entries.value = []
  tip.value = null
  eaten.value = []
  diary.value = {}
  try {
    const nextRole = currentRole()
    if (role.value.id !== nextRole.id) showDetails.value = false
    role.value = nextRole
    goal.value = effectiveGoal(today.value)
    entries.value = getPlanEntries()
    eaten.value = readActualMeals()
    try { tip.value = nextTip() } catch { tip.value = null }
    diary.value = readWellness().days[today.value] || { foods: [] }
    const foods = actualFoods(today.value, entries.value, eaten.value, diary.value)
    const [estimate, actual, planned] = await Promise.all([
      estimateCurrentEnergy(today.value),
      foods.length ? nutritionSummary(foods) : null,
      todayEntries.value.length ? nutritionSummary(todayEntries.value.map(entry => planNutritionFood(entry.detail, entry.leftoverPortion || 1))) : null,
    ])
    if (version !== refreshVersion || nextRole.id !== currentRole().id) return
    energy.value = estimate
    actualNutrition.value = actual
    plannedNutrition.value = planned
  } catch (e) {
    if (version === refreshVersion) error.value = e.message
  } finally {
    if (version === refreshVersion) pending.value = false
  }
}

onShow(refresh)
</script>
<style scoped>
.hero { margin: 6rpx 0 24rpx }
.hello { font-family: Georgia, 'Songti SC', 'SimSun', serif; font-size: 47rpx; line-height: 1.35; font-weight: 700 }
.role-line { margin-top: 10rpx; font-size: 27rpx }
.plain { margin: 0; padding: 0; color: inherit; line-height: 1.55; font-size: 27rpx; background: transparent; text-align: left }
.switch, .info { color: #526d4c; padding: 10rpx 0 }
.goal { color: #8c462d; background: #f7e7d5; border-radius: 40rpx; padding: 8rpx 22rpx; flex: none }
.card { padding: 22rpx 26rpx; border-radius: 28rpx }
.first { font-size: 34rpx; margin: 0 }
.card-head { margin-bottom: 12rpx }
.energy-metrics { display: grid; grid-template-columns: 1fr 1fr; background: #edf2e6; padding: 18rpx 0; border-radius: 22rpx; color: #345338; font-size: 22rpx }
.energy-metrics > view { text-align: center }
.energy-metrics > view + view { border-left: 1px solid #d2ddc8 }
.energy-metrics .meta { color: #4c6747 }
.energy-metrics .metric { font-size: 46rpx; font-weight: 650; font-variant-numeric: tabular-nums }
.intake { margin: 20rpx 0 4rpx; font-weight: 550; line-height: 1.55 }
.setup, .next-meal { text-align: left; font-size: 29rpx; line-height: 1.5; color: #345338; background: #e7eedf; padding: 21rpx 22rpx; margin: 10rpx 0 0; border-radius: 18rpx }
.next-meal { display: flex; align-items: center; justify-content: space-between; padding: 26rpx; font-weight: 650; border: 1px solid #d7e0ca; border-radius: 26rpx }
.nutrient-row { padding: 11rpx 0; font-size: 26rpx; line-height: 1.5 }
.nutrient-row .row { margin-bottom: 7rpx }
.details { border-top: 1px solid #ecdfcd; margin-top: 18rpx; padding-top: 10rpx }
.detail-title { margin: 15rpx 0 6rpx; font-size: 28rpx; font-weight: 600 }
.source { word-break: break-all; margin-top: 8rpx }
.meal-row { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; padding: 18rpx 0; border-top: 1px solid #f0e6da }
.meal-photo { width: 84rpx; height: 84rpx; flex: none; border-radius: 16rpx }
.meal-main { min-width: 0; flex: 1; line-height: 1.5; overflow-wrap: anywhere }
.meal-name { font-weight: 650; margin-right: 14rpx }
.meal-status { flex: none; font-size: 24rpx; padding: 5rpx 14rpx; border-radius: 20rpx; background: #f7eee2; color: #69523c }
.meal-status.planned { background: #fae7d8; color: #8f482b }
.meal-status.done, .action { background: #496846; color: #fff; border-color: #496846 }
.links { justify-content: flex-start; gap: 12rpx; margin-top: 12rpx; flex-wrap: wrap }
.links .small { padding: 16rpx 22rpx }
.physical { width: 100%; color: #7d6b5c; padding: 8rpx 0 }
.retry { margin-left: 12rpx }


.hero.cover { padding: 30rpx; margin:0 0 24rpx }
.hero-food,.hero-shade { position:absolute; right:-1px; top:0; height:100%; width:54% }
.hero .hero-shade { width:56%; background:linear-gradient(90deg,#275440 5%,rgba(39,84,64,.75) 25%,transparent 76%) }
.hero.cover { background:#275440 }
.hero .hello,.hero .role-line,.date-stamp { position:relative; color:#fffdf1 }
.date-stamp { font-size:23rpx; color:#d8e9c4; letter-spacing:2rpx }
.hero .hello { margin:14rpx 0 20rpx; font-size:45rpx; width:440rpx; text-shadow:0 1px 6px #214532 }
.hero .wish { font-size:30rpx; font-weight:500; margin-top:4rpx }
.hero .role-line { justify-content:flex-start; gap:12rpx; flex-wrap:wrap }
.hero .plain { margin:0; border-radius:99rpx; padding:10rpx 18rpx; background:#ffffff24; color:white }
.hero .plain.goal { background:#fbe4b6; color:#65451c }
.energy-card .energy-metrics { background:transparent; gap:14rpx; padding:0; margin:22rpx 0 }
.energy-metrics > view { background:#eef5e8; border-radius:24rpx; padding:18rpx 8rpx; text-align:center }
.energy-metrics > view + view { background:#fcf1de; border:0 }
.energy-metrics .metric { font-size:48rpx; line-height:1.35 }
.nutrient-row progress { border-radius:99rpx; overflow:hidden; margin-top:8rpx }
.meal-row .meal-photo { width:104rpx; height:104rpx; border-radius:24rpx }

</style>
