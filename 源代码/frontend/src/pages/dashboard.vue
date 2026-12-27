<template>
  <view class="page journal">
    <view class="heading">饮食管理周报</view>
    <view class="row nav"><button class="small" @click="move(-7)">上一周</button><button class="small" @click="openCurrentWeek">本周</button><button class="small" :disabled="dates[0] >= today" @click="move(7)">下一周</button></view>
    <view class="meta range">{{ dates[0] }} 至 {{ dates[6] }}</view>
    <view v-if="error" class="message">{{ error }}<button class="small" @click="load">重试</button></view>
    <template v-else>
      <view class="card cover overview">
        <view class="section first">本周概览</view>
        <view class="metrics"><view><text class="metric">{{ summary.completed }}/{{ summary.planned }}</text><view class="meta">计划餐次已吃</view></view><view><text class="metric">{{ summary.loggedDays }}/7</text><view class="meta">饮食记录天数</view></view><view><text class="metric">{{ summary.activityMinutes }}</text><view class="meta">活动分钟</view></view></view>
        <view class="week-strip">
          <view v-for="(item,i) in days" :key="item.date" class="weekday" :class="{logged:item.foods > 0 || item.eaten > 0}">{{ weekdays[i] }}</view>
        </view>
        <view class="strip-note">浅绿标记有饮食记录的日期</view>
      </view>
      <view class="card">
        <view class="section first">日均摄入 · 营养参考</view>
        <view v-if="healthBusy" class="meta">正在整理记录…</view>
        <view v-else-if="healthError" class="message">{{ healthError }}</view>
        <template v-else-if="health">
          <view class="subline">完整记录 {{ health.completeDays }}/{{ health.expectedDays }} 天 · 营养信息齐全 {{ health.coveredDays }}/{{ health.expectedDays }} 天</view>
          <view v-if="health.coveredDays" class="metrics"><view><text class="metric">{{ health.averages.kcal }}</text><view class="meta">日均摄入 kcal</view></view><view><text class="metric">{{ health.averages.protein }}</text><view class="meta">平均蛋白质 g</view></view></view>
          <view v-if="health.coveredDays" class="meta">碳水 {{ health.averages.carbs }} g · 脂肪 {{ health.averages.fat }} g · 膳食纤维 {{ health.averages.fiber }} g</view>
          <view v-else class="meta">完整记录一天的饮食，营养信息齐全后就能查看日均摄入。</view>
          <view v-if="health.coveredDays && health.coveredDays < 7" class="meta">以上仅为 {{ health.coveredDays }} 天的平均值，还不能代表整周平均。</view>
          <button v-if="!health.coveredDays" class="small" @click="go('record?date=' + (dates[6] > today ? today : dates[6]))">补充饮食记录</button>
          <view v-if="health.plan.total" class="meta">计划完成 {{ health.plan.completed }}/{{ health.plan.total }}（{{ health.plan.percent }}%）</view>
          <view class="section">身体与运动</view>
          <view v-if="bodyChange.currentWeight != null" class="meta">
            本周平均体重 {{ bodyChange.currentWeight }} kg
            <text v-if="health.weightTrend != null"> · 较上周 {{ signed(health.weightTrend) }} kg</text>
            <text v-else> · 再记几次就能比较趋势</text>
          </view>
          <view v-if="health.waistChange != null" class="meta">腰围变化 {{ signed(health.waistChange) }} cm</view>
          <view v-if="bodyChange.bodyFatChange != null" class="meta">体脂率变化 {{ signed(bodyChange.bodyFatChange) }} 个百分点</view>
          <view v-if="health.steps.days" class="meta">日均 {{ health.steps.average }} 步（{{ health.steps.days }} 天）<text v-if="health.stepChange != null"> · 较上周 {{ signed(health.stepChange) }} 步</text></view>
          <view v-if="health.activity.days" class="meta">活动 {{ health.activity.minutes }} 分钟（{{ health.activity.days }} 天）<text v-if="health.activityChange != null"> · 较上周 {{ signed(health.activityChange) }} 分钟</text></view>
          <view v-if="health.training.plannedDays" class="meta">完成训练 {{ health.training.completedDays }}/{{ health.training.plannedDays }} 天</view>
          <view v-if="!health.steps.days && !health.activity.days && !weightRows.length && !health.training.plannedDays" class="meta">记下体重或运动，看看每周的变化。</view>
          <view v-if="bodyChange.performanceNotes.length" class="meta">近期训练表现：{{ bodyChange.performanceNotes.join('；') }}</view>
        </template>
      </view>
      <view class="card">
        <view class="section first">能量估算与目标调整建议</view>
        <view v-if="calibrationBusy" class="meta">正在读取上次建议…</view>
        <view v-else-if="calibrationError" class="meta">暂时无法读取建议，请到身体趋势查看。</view>
        <template v-else-if="calibrationReview">
          <view v-if="calibration?.active && calibration.confirmedTarget != null" class="meta">已确认的当前目标 {{ calibration.confirmedTarget }} kcal／日（{{ calibration.deltaKcal > 0 ? '+' : '' }}{{ calibration.deltaKcal }}）</view>
          <view class="meta">{{ calibrationReview.status === 'INSUFFICIENT' ? '持续记录饮食和运动后，再看看目标是否合适。' : calibrationReview.reason }}</view>
          <button class="small" @click="showBasis = !showBasis">{{ showBasis ? '收起计算依据' : '查看计算依据' }}</button>
          <view v-if="showBasis">
            <view v-if="calibrationReview.originalPredictedTdee != null" class="subline">初始预计消耗 {{ calibrationReview.originalPredictedTdee }} kcal／日</view>
            <view v-if="calibrationReview.currentPredictedTdee != null" class="subline">当前预计消耗 {{ calibrationReview.currentPredictedTdee }} kcal／日</view>
            <view v-if="calibrationReview.exploratoryTdeeLow != null && calibrationReview.exploratoryTdeeHigh != null" class="subline">趋势估算范围 {{ calibrationReview.exploratoryTdeeLow }}–{{ calibrationReview.exploratoryTdeeHigh }} kcal／日</view>
            <view class="meta">记录完整度 {{ confidenceLabel(calibrationReview.confidence) }} · {{ calibrationReview.quality?.nutritionCoveredDays ?? 0 }}/{{ calibrationReview.quality?.observationDays ?? 0 }} 天有完整营养信息</view>
            <view class="meta">根据你记录的饮食、体重和活动估算。</view>
          </view>
        </template>
        <view v-else class="meta">记录一段时间后，可查看目标调整建议。</view>
        <view v-if="historyError && !calibration" class="meta">当前校准记录暂不可用。</view>
        <button class="secondary" @click="go('trends')">查看趋势与饮食目标调整建议</button>
      </view>
      <view class="section">每日记录</view>
      <view v-for="item in days" :key="item.date" class="subline row"><view>{{ item.label }} <text v-if="item.date === today" class="accent">今天</text></view><view class="meta">计划 {{ item.planned }} · 已吃 {{ item.eaten }} · 食物 {{ item.foods }} 项</view></view>
      <view class="section">按食物类别记录的总克数</view>
      <view class="meta">按手动记录的重量汇总。</view>
      <view v-if="!groupRows.some(item => item.grams)" class="message">本周还没有填写食物克数。</view>
      <view v-for="item in groupRows.filter(item => item.grams)" :key="item.id" class="group"><view class="row"><text>{{ item.label }}</text><text>{{ item.grams }} 克</text></view><view class="track"><view class="fill" :style="{ width: item.width + '%' }" /></view></view>
      <view class="section">体重记录</view>
      <view v-if="!weightRows.length" class="meta">本周没有填写体重。</view>
      <view v-for="item in weightRows" :key="item.date" class="subline row"><text>{{ item.date }}</text><text>{{ item.weight }} 千克</text></view>
      <button class="secondary" @click="go('trends')">查看 7 日体重均值与身体趋势</button>
      <button class="secondary" @click="askAi">请 AI 结合记录分析这一周</button>
      <view class="section">阶段进展</view>
      <view v-if="!summary.achievements.length" class="meta">开始记录饮食后，这里会显示本周的进展。</view>
      <view v-for="name in summary.achievements" :key="name" class="subline">✓ {{ name }}</view>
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
import { weeklyHealthReport } from '../health-trends'
import { currentRoleId } from '../roles'
import { currentCalibration, calibrationHistory } from '../energy-calibration'

const today = todayDate(), anchor = ref(today), error = ref('')
const plan = ref([]), eaten = ref([]), wellness = ref({ days: {} }), household = ref({ cooked: [] }), feedback = ref([])
const health = ref(null), healthBusy = ref(false), healthError = ref('')
const calibration = ref(null), calibrationReview = ref(null), calibrationBusy = ref(false), calibrationError = ref(''), historyError = ref(false)
const weekdays = ['一','二','三','四','五','六','日']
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
const bodyChange = computed(() => {
  const current = dates.value, previous = current.map(date => shiftPlanDate(date, -7))
  const weightsFor = days => days.map(date => wellness.value.days[date]?.physical?.weight).filter(Number.isFinite)
  const currentWeights = weightsFor(current), previousWeights = weightsFor(previous)
  const bodyFatFor = days => days.map(date => wellness.value.days[date]?.physical?.bodyFatPercent).filter(Number.isFinite)
  const currentFat = bodyFatFor(current), previousFat = bodyFatFor(previous)
  const performanceNotes = current.map(date => wellness.value.days[date]?.physical?.trainingPerformance?.trim()).filter(Boolean)
  return {
    currentWeight: currentWeights.length ? roundMean(currentWeights) : null,
    previousWeight: previousWeights.length ? roundMean(previousWeights) : null,
    bodyFatChange: currentFat.length && previousFat.length ? Number((roundMean(currentFat) - roundMean(previousFat)).toFixed(1)) : null,
    performanceDays: performanceNotes.length,
    performanceNotes: [...new Set(performanceNotes)].slice(0, 2),
  }
})
const showBasis = ref(false)
function openCurrentWeek() {
  anchor.value = today
  loadHealth()
}
function load() {
  showBasis.value = false
  try {
    plan.value = getPlanEntries(); eaten.value = readActualMeals(); wellness.value = readWellness()
    household.value = readHousehold(); feedback.value = readRecipeFeedback(); error.value = ''
    loadHealth()
    loadCalibration()
  } catch (e) { error.value = e.message }
}
let calibrationRequestId = 0
async function loadCalibration() {
  const id = ++calibrationRequestId, roleId = currentRoleId()
  calibrationBusy.value = true; calibrationError.value = ''; historyError.value = false
  const [currentResult, historyResult] = await Promise.allSettled([currentCalibration(), calibrationHistory()])
  if (id !== calibrationRequestId || roleId !== currentRoleId()) return
  if (currentResult.status === 'fulfilled') calibration.value = currentResult.value
  else { calibration.value = null; calibrationError.value = currentResult.reason?.message || '读取失败' }
  if (historyResult.status === 'fulfilled') {
    const entries = Array.isArray(historyResult.value) ? historyResult.value : []
    const latest = entries[0]?.review || entries[0] || null
    calibrationReview.value = latest
  } else { calibrationReview.value = null; historyError.value = true }
  calibrationBusy.value = false
}
const roundMean = values => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10
const signed = value => (value > 0 ? '+' : '') + value
const confidenceLabel = value => ({ HIGH: '较高', MEDIUM: '一般', LOW: '较低', LOW_SELF_REPORTED: '较低（自报数据）', HIGH_RECORD_COMPLETENESS: '较高（记录完整）', MODERATE_RECORD_COMPLETENESS: '一般（部分记录缺失）', INSUFFICIENT: '不足' }[value] || '未提供')
let requestId = 0
async function loadHealth() {
  const id = ++requestId, roleId = currentRoleId(), end = dates.value[6]
  healthBusy.value = true; healthError.value = ''; health.value = null
  try { const value = await weeklyHealthReport(end, plan.value, eaten.value, wellness.value)
    if (id === requestId && roleId === currentRoleId()) health.value = value }
  catch (e) { if (id === requestId) healthError.value = e.message }
  finally { if (id === requestId) healthBusy.value = false }
}
function move(delta) { const next = shiftPlanDate(anchor.value, delta); if (next && (delta < 0 || planWeekDates(next)[0] <= today)) { anchor.value = next; loadHealth() } }
function askAi() {
  try { uni.setStorageSync('sg.aiHandoff', '这周的饮食和运动有什么变化？下周可以怎么调整？') }
  catch { /* 可在工作台手动提问 */ }
  go('ai-workbench')
}
onLoad((params) => {
  if (params?.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) anchor.value = params.date
})
onShow(load)
</script>
<style scoped>
.nav { margin: 20rpx 0 }.range { margin-bottom: 22rpx }.first { margin-top: 0 }.metrics { display: flex; justify-content: space-between; gap: 12rpx; margin: 24rpx 0 }.metrics>view { flex: 1; text-align: center }.metric { color: #4b3a32; font-size: 38rpx; font-weight: 700 }.group { margin: 24rpx 0 }.track { height: 14rpx; background: #f2e5d5; border-radius: 12rpx; margin-top: 9rpx }.fill { height: 100%; border-radius: 12rpx; background: #8c6c58 }


.journal .overview { padding:30rpx 24rpx }
.journal .metrics { margin:22rpx 0; padding:20rpx 6rpx; background:var(--mint); border-radius:24rpx }
.journal .metrics .metric { font-size:40rpx; font-weight:700 }
.journal .overview .metrics { background:none; padding:4rpx 0 }
.overview .metrics .meta { font-size:22rpx; margin-top:8rpx }
.week-strip { display:flex; gap:10rpx }
.weekday { flex:1; text-align:center; font-size:24rpx; background:#ffffff1f; padding:10rpx 0; border-radius:15rpx }
.weekday.logged { background:#cde9b4; color:#234d39 }
.strip-note { text-align:center; font-size:22rpx; margin-top:14rpx; color:#e2efdc }
.journal .card .meta { line-height:1.65 }

</style>
