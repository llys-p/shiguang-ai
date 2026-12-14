<template>
  <view class="page">
    <view class="hero">
      <view class="hello">{{ greeting }}</view>
      <view class="role-line">
        当前角色：{{ role.name }}
        <text v-if="goalLabel"> · {{ goalLabel }}</text>
        <text v-if="role.habits"> · {{ role.habits }}</text>
      </view>
      <view class="role-actions">
        <button class="small" @click="go('personal')">切换角色</button>
        <button class="small" @click="go('goal')">调整目标</button>
      </view>
    </view>

    <view v-if="error" class="message">{{ error }}<button class="small retry" @click="refresh">重试</button></view>

    <view class="card energy-card">
      <view class="section first">我的每日能量 · {{ goalLabel }}</view>
      <view v-if="energy?.status === 'READY'" class="metrics energy-metrics"><view><text class="metric">{{ energy.tdeeKcal }}</text><view class="meta">预计日总消耗 kcal</view></view><view><text class="metric">{{ energy.targetKcal }}</text><view class="meta">今日摄入目标 kcal</view></view></view>
      <view v-else-if="energy?.status === 'RANGE_ONLY'" class="meta">成人公式范围 {{ energy.tdeeLowKcal }}～{{ energy.tdeeHighKcal }} kcal／日；需选择公式参数才能生成摄入目标。</view>
      <view v-else class="meta">{{ energy?.notes?.[0] || '填写身体档案后显示预测值与营养目标。' }}</view>
      <view v-if="energy?.status === 'READY'" class="meta">静息代谢参考 {{ energy.reeKcal }} kcal／日 · {{ energy.activityBasis }} · {{ energy.confidence === 'LOW' ? '低' : '中' }}可信度。预测值不是手环实测消耗。</view>
      <view v-if="energy?.status === 'READY'" class="subline">{{ diary.foodLogComplete ? '今日实际摄入' : '今日已记录部分' }}：{{ actualNutrition?.complete ? actualNutrition.total.kcal + ' kcal（估算）' : '未完整核算' }} <text class="meta">（{{ actualNutrition?.coveredItems || 0 }}/{{ actualNutrition?.listedItems || 0 }} 项有成分）</text></view>
      <view v-if="energy?.status === 'READY' && actualNutrition?.complete && diary.foodLogComplete" class="subline">按完整记录距今日目标：{{ Math.round(energy.targetKcal - actualNutrition.total.kcal) }} kcal</view>
      <view v-else-if="energy?.status === 'READY'" class="meta">尚未确认完整记录全天饮食；这里不把已知部分当作全天摄入。</view>
      <view v-if="actualNutrition?.missing?.length" class="meta">未核算：{{ actualNutrition.missing.join('、') }}。已知部分 {{ actualNutrition.knownOnly.kcal }} kcal，不能当成今日总摄入。</view>
      <view v-if="plannedNutrition?.listedItems" class="meta">今日计划：{{ plannedNutrition.complete ? plannedNutrition.total.kcal + ' kcal／每人一份' : '营养未完整核算' }}；计划不计入实际摄入。</view>
      <view v-if="energy?.status === 'READY'" class="nutrition-progress"><view v-for="item in nutrients" :key="item.key" class="nutrient-row"><view class="row"><text>{{ item.label }}</text><text>{{ actualNutrition?.complete ? actualNutrition.total[item.key] : '—' }} / {{ item.target }} g</text></view><progress :percent="actualNutrition?.complete ? Math.min(100, Math.round(actualNutrition.total[item.key] / item.target * 100)) : 0" activeColor="#b77745" /></view></view>
      <button class="small" @click="go('profile')">完善身体档案</button><button class="small" @click="go('ai-workbench')">问 AI 下一餐怎么吃</button>
    </view>

    <view class="card today-card">
      <view class="row card-head"><text class="section first">今天的三餐</text><text class="meta">{{ todayDone }}/{{ plannedToday }} 已吃</text></view>
      <view v-for="meal in mealRows" :key="meal.id" class="meal-row" @click="openPlan">
        <image v-if="meal.photo" class="meal-photo" :src="meal.photo.src" mode="aspectFill" lazy-load />
        <view class="meal-main">
          <text class="meal-name">{{ meal.label }}</text>
          <text class="meta">{{ meal.detail }}</text>
        </view>
        <view class="meal-status" :class="{ done: meal.status === '已记录', planned: meal.status !== '待安排' }">{{ meal.status }}</view>
      </view>
      <view class="row links">
        <button class="small" @click.stop="openPlan">去计划里安排</button>
        <button class="small" @click.stop="go('record?date=' + today)">记录今天吃了什么</button>
      </view>
    </view>

    <view class="card overview-card">
      <view class="section first">今日实际记录</view>
      <view class="meta">已记录 {{ diary.foods?.length || 0 }} 项食物 · {{ eatenToday }} 道计划菜已确认吃过</view>
      <view class="meta">手工记录重量 {{ recordedGrams }} 克；食材成分按 USDA 来源估算，未覆盖的食物不会当作零热量。</view>
      <button class="small" @click="go('record?date=' + today)">继续记录今天吃了什么</button>
    </view>
    <view class="card overview-card">
      <view class="section first">今日身体状态</view>
      <view class="meta">{{ physicalSummary }}</view>
      <button class="small" @click="go('record?date=' + today + '&tab=body')">查看或补充身体记录</button>
      <button class="small" @click="go('trends')">查看身体趋势与目标进度</button>
    </view>
    <view class="card overview-card">
      <view class="section first">AI 建议</view>
      <view class="meta">结合今天的实际摄入、训练和近几周趋势提问；记录不足时会先说明缺口。长期目标只有在身体趋势页确认后才会调整。</view>
      <button class="small" @click="askTodayAi">分析今天，建议下一餐</button>
    </view>
    <view class="meta foot">计划与实际记录分开统计；冰箱库存由全家共用。</view>
  </view>
  <!-- #ifdef MP-WEIXIN -->
  <MpPrimaryNav active="home" />
  <!-- #endif -->
</template>
<script setup>
// #ifdef MP-WEIXIN
import MpPrimaryNav from '../components/MpPrimaryNav.vue'
// #endif
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { go } from '../kitchen'
import { recipePhoto } from '../recipe-photos'
import { effectiveGoal } from '../goal-periods'
import { getPlanEntries, planMeals, todayDate } from '../meal-plan'
import { readActualMeals } from '../progress'
import { currentRole } from '../roles'
import { readWellness, wellnessGoals } from '../wellness'
import { estimateCurrentEnergy, nutritionSummary, actualFoods } from '../energy'

const today = todayDate()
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

const greeting = computed(() => {
  const hour = new Date().getHours()
  const word = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  return word + '，今天也要好好吃饭。'
})
const goalLabel = computed(() => wellnessGoals.find((item) => item.id === goal.value)?.label || '')
const todayEntries = computed(() => entries.value.filter((entry) => entry.date === today))
const mealRows = computed(() => planMeals.map((meal) => {
  const rows = todayEntries.value.filter((entry) => entry.meal === meal.id)
  const eatenRows = rows.filter((entry) => eaten.value.some((row) => row.key === entry.key))
  const diaryRows = (diary.value.foods || []).filter((food) => food.meal === meal.id)
  let status = '待安排'
  if (rows.length && eatenRows.length === rows.length) status = '已记录'
  else if (diaryRows.length) status = '已记录'
  else if (rows.length) status = '已安排'
  const detail = rows.length
    ? rows.map((entry) => entry.detail.dish.title).join('、')
    : diaryRows.length ? '已手动记录：' + diaryRows.map((food) => food.name).join('、') : '还没有安排'
  return { id: meal.id, label: meal.label, status, detail, photo: rows.length ? recipePhoto(rows[0].detail.dish.id, rows[0].detail.dish.title) : null }
}))
const plannedToday = computed(() => todayEntries.value.length)
const todayDone = computed(() => todayEntries.value.filter((entry) => eaten.value.some((row) => row.key === entry.key)).length)
const eatenToday = todayDone
const recordedGrams = computed(() => (diary.value.foods || []).reduce((total, food) => total + (Number(food.grams) || 0), 0))
const physicalSummary = computed(() => {
  const physical = diary.value.physical || {}
  const kinds = { REST: '休息日', STRENGTH: '力量训练', CARDIO: '有氧训练', MIXED: '混合训练' }
  const parts = [kinds[physical.trainingKind] || '尚未记录训练类型']
  if (Number.isFinite(physical.activityMinutes)) parts.push('活动 ' + physical.activityMinutes + ' 分钟')
  if (Number.isFinite(physical.activityKcal)) parts.push('手动记录消耗 ' + physical.activityKcal + ' 千卡')
  return parts.join(' · ')
})

function openPlan() {
  try { uni.setStorageSync('sg.pendingPlanDate', today) } catch { /* 计划页仍可从本周开始 */ }
  go('plan')
}
function askTodayAi() {
  try { uni.setStorageSync('sg.aiHandoff', '请结合我今天实际记录的饮食、身体状态、训练和最近趋势，分析下一餐怎么安排。先说明记录是否完整、营养是否可核算；不要自行修改长期目标。') }
  catch { /* 工作台仍可手动提问 */ }
  go('ai-workbench')
}
async function refresh() {
  error.value = ''
  try {
    role.value = currentRole()
    goal.value = effectiveGoal(today)
    entries.value = getPlanEntries()
    eaten.value = readActualMeals()
    diary.value = readWellness().days[today] || { foods: [] }
    const roleId = role.value.id
    const [estimate, actual, planned] = await Promise.all([
      estimateCurrentEnergy(today),
      nutritionSummary(actualFoods(today, entries.value, eaten.value, diary.value)),
      nutritionSummary(todayEntries.value.filter(entry => Number.isInteger(entry.detail?.dish?.id) && entry.detail.dish.id > 0)
        .map(entry => ({ recipeId: entry.detail.dish.id, servings: entry.detail.servings, portion: 1 }))),
    ])
    if (roleId !== currentRole().id) return
    energy.value = estimate; actualNutrition.value = actual; plannedNutrition.value = planned
  } catch (e) {
    error.value = e.message
  }
}

onShow(() => {
  refresh()
})
</script>
<style scoped>
.hero { margin: 8rpx 0 24rpx }
.hello { font-family: Georgia, 'Songti SC', 'SimSun', serif; font-size: 50rpx; line-height: 1.3; font-weight: 700; color: #4b3a32 }
.role-line { margin: 12rpx 0 16rpx; font-size: 27rpx; color: #7d6b5c }
.role-actions { display: flex; gap: 14rpx; flex-wrap: wrap }
.role-actions .small { margin: 0 }
.today-card { padding: 22rpx 24rpx }
.card-head { align-items: baseline }
.first { margin-top: 0 }
.meal-row { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; padding: 16rpx 0; border-top: 1px solid #ebece2 }
.meal-photo { width: 88rpx; height: 88rpx; flex: none; border-radius: 12rpx }
.meal-main { min-width: 0 }
.meal-name { font-weight: 650; margin-right: 12rpx }
.meal-status { flex: none; font-size: 24rpx; padding: 4rpx 14rpx; border-radius: 20rpx; background: #f7e9d8; color: #655434 }
.meal-status.planned { background: #f5e6d5; color: #4b3a32 }
.meal-status.done { background: #aa5835; color: #fff }
.links { justify-content: flex-start; gap: 12rpx; margin-top: 12rpx; flex-wrap: wrap }
.recipe-card { margin: 14rpx 0 }
.reasons { margin: 10rpx 0 4rpx; padding: 14rpx 16rpx; border-radius: 12rpx; background: #fbf2e8 }
.reasons-title { color: #4b3a32; font-size: 26rpx; font-weight: 650; margin-bottom: 6rpx }
.reason-line { color: #4b3a32; font-size: 25rpx; line-height: 1.55 }
.link-row { width: 100%; display: flex; align-items: center; justify-content: space-between; text-align: left; background: #fffcf6; border: 1px solid #ead8c2; border-radius: 18rpx; padding: 20rpx 24rpx; margin: 12rpx 0; color: #4b3a32; font: inherit; line-height: 1.4 }
.link-row .title { font-size: 31rpx }
.retry { margin-left: 12rpx }
.foot { margin-top: 26rpx }
.energy-card { margin-bottom: 22rpx }
.energy-metrics { display: flex; justify-content: space-around; margin: 14rpx 0 }
.nutrient-row { margin: 16rpx 0 }
</style>
