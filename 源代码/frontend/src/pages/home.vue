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
      <view class="meta">手工记录重量 {{ recordedGrams }} 克；目前缺少食物成分数据，热量与蛋白质等营养摄入暂无法核算。</view>
      <button class="small" @click="go('record?date=' + today)">继续记录今天吃了什么</button>
    </view>
    <view class="card overview-card">
      <view class="section first">今日身体状态</view>
      <view class="meta">{{ physicalSummary }}</view>
      <button class="small" @click="go('record?date=' + today + '&tab=body')">查看或补充身体记录</button>
    </view>
    <view class="meta foot">计划与实际记录分开统计；冰箱库存由全家共用。</view>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { go } from '../kitchen'
import { recipePhoto } from '../recipe-photos'
import { effectiveGoal } from '../goal-periods'
import { getPlanEntries, planMeals, todayDate } from '../meal-plan'
import { readActualMeals } from '../progress'
import { currentRole } from '../roles'
import { readWellness, wellnessGoals } from '../wellness'

const today = todayDate()
const role = ref(currentRole())
const goal = ref('BALANCE')
const entries = ref([])
const eaten = ref([])
const diary = ref({})
const error = ref('')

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
function refresh() {
  error.value = ''
  try {
    role.value = currentRole()
    goal.value = effectiveGoal(today)
    entries.value = getPlanEntries()
    eaten.value = readActualMeals()
    diary.value = readWellness().days[today] || { foods: [] }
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
</style>
