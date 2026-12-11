<template>
  <view class="page">
    <view class="heading">身体趋势</view>
    <view class="meta">当前角色：{{ role.name }} · 记录来自本机；7 日移动平均仅在窗口内至少有 4 次体重时显示。</view>
    <view v-if="error" class="message">{{ error }}</view>
    <view class="card">
      <view class="section first">最近 7 日的体重移动平均</view>
      <view v-if="!weightRows.length" class="meta">还没有体重记录。先记下今天的体重，过一段时间再观察趋势。</view>
      <view v-else class="chart">
        <view v-for="row in weightRows" :key="row.date" class="chart-column">
          <view class="bar" :style="{height: row.height + '%'}" />
          <text class="bar-label">{{ row.average7 ?? '—' }}</text>
          <text class="bar-date">{{ row.date.slice(5) }}</text>
        </view>
      </view>
      <view class="meta">每个柱子为截至该日的 7 日移动平均，单位千克；柱高仅用于比较当前显示区间。</view>
    </view>
    <view class="card">
      <view class="section first">记录日历</view>
      <view class="calendar">
        <text v-for="label in weekdays" :key="label" class="weekday">{{ label }}</text>
        <view v-for="index in calendarOffset" :key="'pad-' + index" class="calendar-pad" />
        <button v-for="row in series" :key="row.date" class="day" :class="{ selected: selected === row.date, logged: row.weight != null }" @click="selected = row.date">
          <text>{{ row.date.slice(-2) }}</text><text class="dot">{{ row.weight != null ? '●' : '·' }}</text>
        </button>
      </view>
      <view class="subline">{{ selected }} · {{ selectedRow.weight != null ? '体重 ' + selectedRow.weight + ' kg' : '未记录体重' }}{{ selectedRow.average7 != null ? ' · 7 日均值 ' + selectedRow.average7 + ' kg' : '' }}</view>
      <view class="meta">{{ selectedRow.waistCm != null ? '腰围 ' + selectedRow.waistCm + ' cm · ' : '' }}{{ selectedRow.steps != null ? '步数 ' + selectedRow.steps + ' · ' : '' }}{{ selectedRow.activityMinutes != null ? '活动 ' + selectedRow.activityMinutes + ' 分钟' : '' }}</view>
      <view v-if="selectedRow.trainingPerformance" class="meta">训练表现：{{ selectedRow.trainingPerformance }}</view>
      <button class="secondary" @click="go('record?date=' + selected + '&tab=body')">{{ selectedRow.weight != null ? '修改这一天的记录' : '记录这一天的身体情况' }}</button>
    </view>
    <view class="card">
      <view class="section first">动态目标复核</view>
      <view class="meta">默认评估连续 28 天。摄入记录需由你确认全天完整，并且每项食物都能核算营养；首末周各需至少 4 次体重记录。</view>
      <button class="secondary" :disabled="busy" @click="review">{{ busy ? '正在核算…' : '评估是否需要调整' }}</button>
      <view v-if="result && !result.ready" class="message">暂不建议调整：{{ result.missing.join('；') }}。继续沿用原预测值。</view>
      <template v-if="result?.ready">
        <view class="subline">{{ result.windowDays }} 天完整可核算 {{ result.coveredDays }} 天 · 平均已记录摄入 {{ result.averageIntakeKcal }} kcal／日</view>
        <view class="subline">首末周体重均值差 {{ result.weightChange > 0 ? '+' : '' }}{{ result.weightChange }} kg · 约 {{ result.weeklyChange }} kg／周</view>
        <view class="meta">{{ result.reason }}</view>
        <view v-if="result.deltaKcal" class="comparison">每日目标 {{ result.beforeKcal }} → {{ result.afterKcal }} kcal（{{ result.deltaKcal > 0 ? '+' : '' }}{{ result.deltaKcal }}）</view>
        <view v-else class="comparison">当前目标 {{ result.beforeKcal }} kcal，建议维持。</view>
        <view class="meta">{{ result.caveat }}</view>
        <button v-if="result.deltaKcal && !confirmed" class="primary" @click="confirm">确认采用新目标</button>
        <view v-if="confirmed" class="accent">已由你确认。今日与计划页会显示调整后的目标。</view>
      </template>
    </view>
    <button v-if="currentAdjustment" class="secondary" @click="resetAdjustment">恢复初始预测目标（当前 {{ currentAdjustment.deltaKcal > 0 ? '+' : '' }}{{ currentAdjustment.deltaKcal }} kcal）</button>
    <button class="secondary" @click="askAi">让 AI 结合最近趋势给建议</button>
    <view class="meta">AI 建议为信息参考，不替代医疗建议；修改长期目标需在这里由你确认。</view>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { go } from '../kitchen'
import { todayDate } from '../meal-plan'
import { getPlanEntries } from '../meal-plan'
import { readActualMeals } from '../progress'
import { readWellness } from '../wellness'
import { effectiveGoal } from '../goal-periods'
import { currentRole } from '../roles'
import { estimateCurrentEnergy } from '../energy'
import { calibrationReview, trendSeries } from '../health-trends'
import { confirmTargetAdjustment, clearTargetAdjustment, readTargetAdjustment } from '../target-adjustment'

const today = todayDate(), selected = ref(today), role = ref(currentRole())
const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const wellness = ref({ days: {} }), error = ref(''), busy = ref(false), result = ref(null), confirmed = ref(false)
const currentAdjustment = ref(null)
const series = computed(() => trendSeries(wellness.value, today))
const calendarOffset = computed(() => (new Date(series.value[0].date + 'T00:00:00').getDay() + 6) % 7)
const selectedRow = computed(() => series.value.find(row => row.date === selected.value) || series.value.at(-1))
const weightRows = computed(() => {
  const rows = series.value.filter(row => row.average7 != null).slice(-7)
  if (!rows.length) return []
  const min = Math.min(...rows.map(row => row.average7)) - .5
  const max = Math.max(...rows.map(row => row.average7)) + .5
  return rows.map(row => ({ ...row, height: Math.round(20 + 75 * (row.average7 - min) / (max - min)) }))
})
function load() {
  try { role.value = currentRole(); wellness.value = readWellness(); currentAdjustment.value = readTargetAdjustment(); error.value = ''; result.value = null; confirmed.value = false }
  catch (e) { error.value = e.message }
}
async function review() {
  if (busy.value) return
  busy.value = true; error.value = ''; result.value = null; confirmed.value = false
  try { const goal = effectiveGoal(today); const energy = await estimateCurrentEnergy(today)
    const baseline = energy?.adjustment ? { ...energy, targetKcal: energy.targetKcal - energy.adjustment.deltaKcal } : energy
    result.value = await calibrationReview(today, goal, baseline, getPlanEntries(), readActualMeals(), wellness.value) }
  catch (e) { error.value = e.message }
  finally { busy.value = false }
}
function confirm() {
  try { currentAdjustment.value = confirmTargetAdjustment(result.value, effectiveGoal(today)); confirmed.value = true }
  catch (e) { error.value = e.message }
}
function resetAdjustment() {
  try { clearTargetAdjustment(); currentAdjustment.value = null; confirmed.value = false; result.value = null }
  catch (e) { error.value = e.message }
}
function askAi() {
  try { uni.setStorageSync('sg.aiHandoff', '请结合我最近几周的体重、活动和训练记录分析饮食目标。先说明数据完整度；如果证据不足请不要判断趋势或建议改热量。') }
  catch { /* 工作台仍可手动提问 */ }
  go('ai-workbench')
}
onShow(load)
</script>
<style scoped>
.first { margin-top: 0 }.chart { height: 240rpx; display: flex; gap: 5rpx; align-items: flex-end; margin: 22rpx 0 }.chart-column { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center }.bar { width: 32rpx; background: #9ab795; border-radius: 10rpx 10rpx 0 0 }.bar-label,.bar-date { font-size: 18rpx; color: #655b50 }.calendar { display: grid; grid-template-columns: repeat(7, 1fr); gap: 7rpx; margin: 18rpx 0 }.weekday { text-align: center; color: #7d6b5c; font-size: 22rpx }.calendar-pad { min-height: 50rpx }.day { min-width: 0; padding: 9rpx 0; font-size: 22rpx; background: #f8f4e9; color: #5c534b; border-radius: 12rpx; line-height: 1.2 }.day.selected { background: #8fae87; color: white }.day.logged .dot { color: #759b6e }.day.selected .dot { color: white }.dot { display: block; font-size: 17rpx }.comparison { font-size: 34rpx; font-weight: 700; color: #52734f; margin: 20rpx 0 }
</style>
