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
      <view class="meta">评估最近 28 天的实际记录。全天摄入需由你标记完整、食物营养可核算；每周至少 4 次体重、3 天活动记录。证据不足时保持原目标。</view>
      <label class="risk"><checkbox :checked="eatingDisorderRisk" @click="eatingDisorderRisk = !eatingDisorderRisk" />存在进食障碍风险或正在接受相关治疗</label>
      <button class="secondary" :disabled="busy" @click="review">{{ busy ? '正在核算…' : '评估是否需要调整' }}</button>
      <template v-if="result">
        <view class="subline">观察 {{ result.quality?.observationDays || 0 }}/28 天 · 完整且可核算 {{ result.quality?.nutritionCoveredDays || 0 }}/23 天 · 体重 {{ result.quality?.weightDays || 0 }} 天 · 活动 {{ result.quality?.activityDays || 0 }} 天</view>
        <view v-if="result.status === 'INSUFFICIENT'" class="message">数据不足，暂不调整目标。<view v-for="(gap, index) in result.quality?.gaps || []" :key="index" class="gap">{{ gap }}</view></view>
        <view v-else class="meta">{{ result.reason }}</view>
        <view v-if="result.status !== 'INSUFFICIENT'" class="comparison">每日目标 {{ result.previousTarget }} → {{ result.proposedTarget }} kcal <text v-if="result.deltaKcal">（{{ result.deltaKcal > 0 ? '+' : '' }}{{ result.deltaKcal }}）</text></view>
        <view v-if="result.status === 'PROPOSED' && !decision" class="actions">
          <button class="primary" :disabled="busy" @click="decide('ACCEPT')">确认采用</button>
          <button class="secondary" :disabled="busy" @click="decide('DEFER')">继续观察</button>
          <button class="secondary" :disabled="busy" @click="decide('REJECT')">拒绝建议</button>
        </view>
        <view v-if="decision" class="accent">{{ decision.message }}</view>
        <button class="link" @click="showBasis = !showBasis">{{ showBasis ? '收起计算依据' : '查看计算依据和记录质量' }}</button>
        <view v-if="showBasis" class="basis">
          <view class="subline">原始预测 TDEE：{{ result.originalPredictedTdee ?? '—' }} kcal/日 · 当前预测 TDEE：{{ result.currentPredictedTdee ?? '—' }} kcal/日</view>
          <view class="subline">趋势反推探索区间：{{ result.exploratoryTdeeLow == null ? '数据不足' : result.exploratoryTdeeLow + '–' + result.exploratoryTdeeHigh + ' kcal/日' }}</view>
          <view class="subline">完整记录日的平均摄入：{{ result.intake?.kcal ?? '—' }} kcal，蛋白质 {{ result.intake?.protein ?? '—' }} g，碳水 {{ result.intake?.carbs ?? '—' }} g，脂肪 {{ result.intake?.fat ?? '—' }} g，纤维 {{ result.intake?.fiber ?? '—' }} g</view>
          <view class="subline">周均体重变化：{{ result.trend?.weeklyWeightChangeKg ?? '数据不足' }} kg/周 · 计划完成率 {{ result.trend?.planCompletionPercent == null ? '未记录' : result.trend.planCompletionPercent + '%' }}</view>
          <view v-for="(finding, index) in result.findings || []" :key="index" class="meta">· {{ finding }}</view>
          <view class="meta">{{ result.caveat }}</view>
        </view>
      </template>
    </view>
    <view v-if="decision && !result" class="accent">{{ decision.message }}</view>
    <view v-if="currentAdjustment?.active" class="card"><view class="section first">当前已确认目标</view><view class="subline">{{ currentAdjustment.baselineTarget }} → {{ currentAdjustment.confirmedTarget }} kcal/日 · 生效日期 {{ currentAdjustment.effectiveDate }}</view><button class="secondary" :disabled="busy" @click="resetAdjustment">恢复初始预测目标</button></view>
    <view v-if="history.length" class="card"><view class="section first">复核历史</view><view v-for="item in history" :key="item.review.id" class="history"><text>{{ item.review.observationEnd }} · {{ statusText(item.review.status) }} · {{ decisionText(item.decision) }}</text><text v-if="item.review.proposedTarget != null">{{ item.review.previousTarget }} → {{ item.review.proposedTarget }} kcal</text></view></view>
    <button class="secondary" @click="askAi">让 AI 结合最近趋势给建议</button>
    <view class="meta">AI 建议为信息参考，不替代医疗建议；修改长期目标需在这里由你确认。</view>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { go } from '../kitchen'
import { todayDate } from '../meal-plan'
import { readWellness } from '../wellness'
import { currentRole } from '../roles'
import { trendSeries } from '../health-trends'
import { reviewCalibration, decideCalibration, currentCalibration, calibrationHistory, resetCalibration } from '../energy-calibration'

const today = todayDate(), selected = ref(today), role = ref(currentRole())
const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const wellness = ref({ days: {} }), error = ref(''), busy = ref(false), result = ref(null), decision = ref(null)
const currentAdjustment = ref(null), history = ref([]), showBasis = ref(false), eatingDisorderRisk = ref(false)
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
let loadVersion = 0
async function load() {
  const version = ++loadVersion
  try {
    role.value = currentRole(); wellness.value = readWellness(); error.value = ''; result.value = null; decision.value = null
    const [current, past] = await Promise.all([currentCalibration(), calibrationHistory()])
    if (version !== loadVersion || role.value.id !== currentRole().id) return
    currentAdjustment.value = current; history.value = past || []
  } catch (e) { if (version === loadVersion) error.value = e.message }
}
async function review() {
  if (busy.value) return
  busy.value = true; error.value = ''; result.value = null; decision.value = null; showBasis.value = false
  try { result.value = await reviewCalibration({ endDate: today, eatingDisorderRisk: eatingDisorderRisk.value }); history.value = await calibrationHistory() }
  catch (e) { error.value = e.message }
  finally { busy.value = false }
}
async function decide(action) {
  if (busy.value || !result.value) return
  busy.value = true; error.value = ''
  try {
    decision.value = await decideCalibration(result.value.id, action, { endDate: today, eatingDisorderRisk: eatingDisorderRisk.value })
    ;[currentAdjustment.value, history.value] = await Promise.all([currentCalibration(), calibrationHistory()])
  } catch (e) { error.value = e.message }
  finally { busy.value = false }
}
async function resetAdjustment() {
  if (busy.value) return
  busy.value = true; error.value = ''
  try { decision.value = await resetCalibration(); currentAdjustment.value = await currentCalibration(); history.value = await calibrationHistory() }
  catch (e) { error.value = e.message }
  finally { busy.value = false }
}
const statusText = status => ({ PROPOSED: '待确认建议', NO_CHANGE: '维持目标', INSUFFICIENT: '数据不足' })[status] || status
const decisionText = value => ({ PENDING: '未处理', ACCEPT: '已接受', REJECT: '已拒绝', DEFER: '继续观察', RESET: '已恢复' })[value] || value
function askAi() {
  try { uni.setStorageSync('sg.aiHandoff', '请结合我最近几周的体重、活动和训练记录分析饮食目标。先说明数据完整度；如果证据不足请不要判断趋势或建议改热量。') }
  catch { /* 工作台仍可手动提问 */ }
  go('ai-workbench')
}
onShow(load)
</script>
<style scoped>
.first { margin-top: 0 }.chart { height: 240rpx; display: flex; gap: 5rpx; align-items: flex-end; margin: 22rpx 0 }.chart-column { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center }.bar { width: 32rpx; background: #9ab795; border-radius: 10rpx 10rpx 0 0 }.bar-label,.bar-date { font-size: 18rpx; color: #655b50 }.calendar { display: grid; grid-template-columns: repeat(7, 1fr); gap: 7rpx; margin: 18rpx 0 }.weekday { text-align: center; color: #7d6b5c; font-size: 22rpx }.calendar-pad { min-height: 50rpx }.day { min-width: 0; padding: 9rpx 0; font-size: 22rpx; background: #f8f4e9; color: #5c534b; border-radius: 12rpx; line-height: 1.2 }.day.selected { background: #8fae87; color: white }.day.logged .dot { color: #759b6e }.day.selected .dot { color: white }.dot { display: block; font-size: 17rpx }.comparison { font-size: 34rpx; font-weight: 700; color: #52734f; margin: 20rpx 0 }
.risk { display: flex; align-items: center; gap: 8rpx; margin: 20rpx 0; font-size: 23rpx; color: #755b4c }.risk checkbox { transform: scale(.75) }.actions { display: flex; flex-wrap: wrap; gap: 10rpx; margin: 18rpx 0 }.actions button { flex: 1; min-width: 160rpx; margin: 0 }.gap { margin: 8rpx 0 }.basis { border-top: 1px solid #e4e8d9; margin-top: 14rpx; padding-top: 14rpx }.link { border: none; background: transparent; color: #52734f; font-size: 24rpx; padding: 12rpx 0; text-align: left }.history { display: flex; flex-direction: column; border-top: 1px solid #e9e5d9; padding: 16rpx 0; font-size: 23rpx; color: #655b50 }
</style>
