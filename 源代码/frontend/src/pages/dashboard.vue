<template>
  <view class="page">
    <view class="heading">饮食管理周报</view>
    <view class="row nav"><button class="small" @click="move(-7)">上一周</button><button class="small" @click="anchor = today">本周</button><button class="small" :disabled="dates[0] >= today" @click="move(7)">下一周</button></view>
    <view class="meta range">{{ dates[0] }} 至 {{ dates[6] }}</view>
    <view v-if="error" class="message">{{ error }}<button class="small" @click="load">重试</button></view>
    <template v-else>
      <view class="card">
        <view class="section first">本周概览</view>
        <view class="metrics"><view><text class="metric">{{ summary.completed }}/{{ summary.planned }}</text><view class="meta">计划餐次已吃</view></view><view><text class="metric">{{ summary.loggedDays }}/7</text><view class="meta">有饮食记录的天数</view></view><view><text class="metric">{{ summary.activityMinutes }}</text><view class="meta">已记录活动分钟</view></view></view>
        <view class="meta">计划仅在你确认“已吃”后计入完成；活动分钟来自身体记录。</view>
      </view>
      <view class="section">每日记录</view>
      <view v-for="item in days" :key="item.date" class="subline row"><view>{{ item.label }} <text v-if="item.date === today" class="accent">今天</text></view><view class="meta">计划 {{ item.planned }} · 已吃 {{ item.eaten }} · 食物 {{ item.foods }} 项</view></view>
      <view class="section">按食物类别记录的总克数</view>
      <view class="meta">仅汇总你手动填写的食物；菜谱“已吃”不推算重量或热量。</view>
      <view v-if="!groupRows.some(item => item.grams)" class="message">本周还没有填写食物克数。</view>
      <view v-for="item in groupRows.filter(item => item.grams)" :key="item.id" class="group"><view class="row"><text>{{ item.label }}</text><text>{{ item.grams }} 克</text></view><view class="track"><view class="fill" :style="{ width: item.width + '%' }" /></view></view>
      <view class="section">体重记录</view>
      <view v-if="!weightRows.length" class="meta">本周没有填写体重。</view>
      <view v-for="item in weightRows" :key="item.date" class="subline row"><text>{{ item.date }}</text><text>{{ item.weight }} 千克</text></view>
      <view class="meta">只显示你记录的数值，不根据体重变化评价计划效果。</view>
      <view class="section">阶段进展</view>
      <view v-if="!summary.achievements.length" class="meta">开始记录饮食后，这里会显示本周的进展。</view>
      <view v-for="name in summary.achievements" :key="name" class="subline">✓ {{ name }}</view>
      <view class="meta">{{ report }}</view>
      <button class="secondary" @click="go('plan?date=' + anchor)">查看和调整饮食计划</button>
      <button class="secondary" @click="go('record')">记录实际饮食和身体情况</button>
      <button class="secondary" @click="go('profile')">调整饮食画像</button>
    </template>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { go } from '../kitchen'
import { getPlanEntries, planWeekDates, shiftPlanDate, todayDate } from '../meal-plan'
import { readHousehold } from '../household'
import { readActualMeals, readRecipeFeedback, weekSummary } from '../progress'
import { foodGroups, readWellness } from '../wellness'

const today = todayDate(), anchor = ref(today), error = ref('')
const plan = ref([]), eaten = ref([]), wellness = ref({ days: {} }), household = ref({ cooked: [] }), feedback = ref([])
const dates = computed(() => planWeekDates(anchor.value))
const summary = computed(() => weekSummary(anchor.value, plan.value, eaten.value, wellness.value, household.value, feedback.value))
const days = computed(() => dates.value.map(date => ({ date, label: date.slice(5).replace('-', '月') + '日',
  planned: plan.value.filter(row => row.date === date).length,
  eaten: eaten.value.filter(row => row.date === date).length,
  foods: wellness.value.days[date]?.foods.length || 0 })))
const groupRows = computed(() => {
  const max = Math.max(1, ...Object.values(summary.value.groups))
  return foodGroups.map(item => ({ ...item, grams: summary.value.groups[item.id], width: Math.round(100 * summary.value.groups[item.id] / max) }))
})
const weightRows = computed(() => dates.value.flatMap(date => {
  const weight = wellness.value.days[date]?.physical?.weight
  return weight == null ? [] : [{ date, weight }]
}))
const report = computed(() => {
  const value = summary.value
  if (!value.loggedDays && !value.planned) return '本周还没有计划或实际饮食记录。可以先安排一道菜，再确认实际吃过的内容。'
  return `本周安排了 ${value.planned} 道菜，确认吃过 ${value.completed} 道；有 ${value.loggedDays} 天留下饮食记录。可以根据实际情况调整后续计划。`
})
function load() {
  try {
    plan.value = getPlanEntries(); eaten.value = readActualMeals(); wellness.value = readWellness()
    household.value = readHousehold(); feedback.value = readRecipeFeedback(); error.value = ''
  } catch (e) { error.value = e.message }
}
function move(delta) { const next = shiftPlanDate(anchor.value, delta); if (next && (delta < 0 || planWeekDates(next)[0] <= today)) anchor.value = next }
onLoad((params) => {
  if (params?.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) anchor.value = params.date
})
onShow(load)
</script>
<style scoped>
.nav { margin: 20rpx 0 }.range { margin-bottom: 22rpx }.first { margin-top: 0 }.metrics { display: flex; justify-content: space-between; gap: 12rpx; margin: 24rpx 0 }.metrics>view { flex: 1; text-align: center }.metric { color: #254c38; font-size: 38rpx; font-weight: 700 }.group { margin: 24rpx 0 }.track { height: 14rpx; background: #e6e9df; border-radius: 12rpx; margin-top: 9rpx }.fill { height: 100%; border-radius: 12rpx; background: #698b6d }
</style>
