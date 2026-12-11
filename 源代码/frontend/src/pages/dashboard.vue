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
      <view class="card">
        <view class="section first">实际摄入与数据完整度</view>
        <view v-if="healthBusy" class="meta">正在按实际记录核算营养…</view>
        <view v-else-if="healthError" class="message">{{ healthError }}</view>
        <template v-else-if="health">
          <view class="subline">完整记录 {{ health.completeDays }}/{{ health.expectedDays }} 天 · 营养全部可核算 {{ health.coveredDays }}/{{ health.expectedDays }} 天</view>
          <view v-if="health.coveredDays" class="metrics"><view><text class="metric">{{ health.averages.kcal }}</text><view class="meta">已覆盖日平均 kcal</view></view><view><text class="metric">{{ health.averages.protein }}</text><view class="meta">平均蛋白质 g</view></view></view>
          <view v-if="health.coveredDays" class="meta">碳水 {{ health.averages.carbs }} g · 脂肪 {{ health.averages.fat }} g · 膳食纤维 {{ health.averages.fiber }} g（均为已覆盖日平均估算）</view>
          <view v-else class="meta">记录不足，暂不计算平均摄入；请在记录页确认全天完整记录。</view>
          <view v-if="health.coveredDays < health.expectedDays" class="meta">这些数值不能代表整周平均，也不能据此计算真实能量消耗。</view>
          <view class="meta">计划完成 {{ health.plan.completed }}/{{ health.plan.total }}{{ health.plan.percent == null ? '（无计划）' : '（' + health.plan.percent + '%）' }} · 计划餐次与实际摄入分别统计。</view>
          <view class="meta">本周平均体重 {{ bodyChange.currentWeight == null ? '记录不足' : bodyChange.currentWeight + ' kg' }} · 上周 {{ bodyChange.previousWeight == null ? '记录不足' : bodyChange.previousWeight + ' kg' }} · 周均变化 {{ health.weightTrend == null ? '记录不足（本周/上周 ' + health.weightSamples.current + '/' + health.weightSamples.previous + ' 次）' : (health.weightTrend > 0 ? '+' : '') + health.weightTrend + ' kg' }}</view>
          <view class="meta">腰围变化 {{ health.waistChange == null ? '记录不足' : signed(health.waistChange) + ' cm' }}<template v-if="bodyChange.bodyFatChange != null"> · 体脂率变化 {{ signed(bodyChange.bodyFatChange) }} 个百分点</template> · 步数 {{ health.steps.days ? health.steps.average + ' 步／已记录日（' + health.steps.days + ' 天）' : '未记录' }}</view>
          <view class="meta">步数变化 {{ health.stepChange == null ? '记录不足' : signed(health.stepChange) + ' 步／记录日' }} · 活动 {{ health.activity.minutes }} 分钟／{{ health.activity.days }} 个记录日 · 相比上周 {{ health.activityChange == null ? '记录不足' : signed(health.activityChange) + ' 分钟' }}</view>
          <view class="meta">训练确认完成 {{ health.training.completedDays }}/{{ health.training.plannedDays }} 天{{ health.training.plannedDays ? '' : '（尚无训练安排）' }} · 有训练表现记录 {{ bodyChange.performanceDays }} 天</view>
          <view v-if="bodyChange.performanceNotes.length" class="meta">近期训练表现：{{ bodyChange.performanceNotes.join('；') }}</view>
        </template>
      </view>
      <view class="card">
        <view class="section first">能量估算与目标调整建议</view>
        <view v-if="calibrationBusy" class="meta">正在读取最近的校准摘要…</view>
        <view v-else-if="calibrationError" class="meta">暂时无法读取校准摘要；可前往趋势页查看调整建议。</view>
        <template v-else-if="calibrationReview">
          <view class="subline">原始预测 TDEE {{ calibrationReview.originalPredictedTdee ?? '暂无' }} kcal／日</view>
          <view class="subline">趋势探索性区间 {{ calibrationReview.exploratoryTdeeLow == null || calibrationReview.exploratoryTdeeHigh == null ? '暂无' : calibrationReview.exploratoryTdeeLow + '–' + calibrationReview.exploratoryTdeeHigh + ' kcal／日' }}</view>
          <view class="meta">数据可信度：{{ confidenceLabel(calibrationReview.confidence) }} · {{ calibrationReview.quality?.nutritionCoveredDays ?? 0 }}/{{ calibrationReview.quality?.observationDays ?? 0 }} 天营养可核算</view>
          <view class="meta">{{ calibrationReview.reason || '该摘要来自最近一次保存的校准评估。' }}</view>
          <view v-if="calibration.active && calibration.confirmedTarget != null" class="meta">已确认的当前目标 {{ calibration.confirmedTarget }} kcal／日（{{ calibration.deltaKcal > 0 ? '+' : '' }}{{ calibration.deltaKcal }}）</view>
          <view v-if="calibrationReview.currentPredictedTdee != null && calibrationReview.originalPredictedTdee != null" class="meta">本次评估采用的初始预测 TDEE {{ calibrationReview.currentPredictedTdee }} kcal／日 · 与原始值相差 {{ signed(calibrationReview.currentPredictedTdee - calibrationReview.originalPredictedTdee) }} kcal／日</view>
          <view class="meta">以上依据用户自报记录进行估算，非实测能量消耗。</view>
        </template>
        <view v-else class="meta">还没有已保存的校准评估。达到评估条件后，可在趋势页查看饮食目标调整建议。</view>
        <view v-if="historyError && !calibration" class="meta">当前校准记录暂不可用。</view>
        <button class="secondary" @click="go('trends')">查看趋势与饮食目标调整建议</button>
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
      <button class="secondary" @click="go('trends')">查看 7 日体重均值与身体趋势</button>
      <button class="secondary" @click="askAi">请 AI 结合记录分析这一周</button>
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
import { weeklyHealthReport } from '../health-trends'
import { currentRoleId } from '../roles'
import { currentCalibration, calibrationHistory } from '../energy-calibration'

const today = todayDate(), anchor = ref(today), error = ref('')
const plan = ref([]), eaten = ref([]), wellness = ref({ days: {} }), household = ref({ cooked: [] }), feedback = ref([])
const health = ref(null), healthBusy = ref(false), healthError = ref('')
const calibration = ref(null), calibrationReview = ref(null), calibrationBusy = ref(false), calibrationError = ref(''), historyError = ref(false)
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
    bodyFatChange: currentFat.length && previousFat.length ? roundMean(currentFat) - roundMean(previousFat) : null,
    performanceDays: performanceNotes.length,
    performanceNotes: [...new Set(performanceNotes)].slice(0, 2),
  }
})
const report = computed(() => {
  const value = summary.value
  if (!value.loggedDays && !value.planned) return '本周还没有计划或实际饮食记录。可以先安排一道菜，再确认实际吃过的内容。'
  return `本周安排了 ${value.planned} 道菜，确认吃过 ${value.completed} 道；有 ${value.loggedDays} 天留下饮食记录。可以根据实际情况调整后续计划。`
})
function load() {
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
const confidenceLabel = value => ({ HIGH: '较高', MEDIUM: '一般', LOW: '较低', LOW_SELF_REPORTED: '较低（自报数据）', HIGH_RECORD_COMPLETENESS: '较高（记录完整）', MODERATE_RECORD_COMPLETENESS: '一般（部分记录缺失）', INSUFFICIENT: '不足' }[value] || value || '未提供')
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
  try { uni.setStorageSync('sg.aiHandoff', '请分析我最近一周的实际饮食、训练和身体趋势。明确记录完整度、营养估算依据与不足，不要凭单日体重判断，也不要自行修改长期目标。') }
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
</style>
