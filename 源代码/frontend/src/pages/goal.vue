<template>
  <view class="page">
    <view class="heading">饮食目标</view>
    <view v-if="error" class="message">{{ error }}<button class="small" @click="load">重试</button></view>
    <view class="meta">{{ role.name }} · 选择后自动更新</view>
    <view class="section">我想怎样吃</view>
    <GoalCards :model-value="data.goal || 'BALANCE'" @update:model-value="chooseGoal" />
    <view v-if="effective !== (data.goal || 'BALANCE')" class="meta field-label">今天优先采用{{ label(wellnessGoals, effective) }}</view>
    <view v-if="energy" class="card">
      <template v-if="energy.status === 'READY'">
        <view class="meta">{{ energy.adjustment ? '当前目标' : '初始目标' }} · 每日</view>
        <view class="target">{{ energy.targetKcal }} <text class="meta">千卡</text></view>
        <view class="macro">
          <view v-for="item in nutrients" :key="item.id"><view class="meta">{{ item.label }}</view>{{ energy[item.id] }} g</view>
        </view>
        <view v-for="note in energy.notes.filter(note => note.includes('需人工核对'))" :key="note" class="message">{{ note }}</view>
        <button class="small" @click="details = !details">{{ details ? '收起' : '计算依据' }}</button>
        <view v-if="details">
          <view class="meta">每日预计消耗 {{ energy.tdeeKcal }} 千卡</view>
          <view v-for="note in energy.notes" :key="note" class="meta">{{ note }}</view>
          <view v-for="source in energy.sources" :key="source" class="meta source" @click="copySource(source)">{{ source }}</view>
        </view>
      </template>
      <view v-else-if="energy.status === 'UNSUPPORTED'" class="message">{{ energy.notes[0] }}</view>
      <view v-else class="meta">{{ missingHint }}</view>
      <button v-if="energy.status !== 'READY'" class="small" @click="go('profile')">完善基础档案</button>
    </view>
    <button class="primary" @click="go('ai-meal')">按当前目标推荐菜谱</button>
    <button class="secondary" @click="go('profile?section=advanced')">调整体重与训练设置</button>
      <button class="secondary" @click="periodOpen = !periodOpen">{{ periodOpen ? '收起阶段目标' : '设定一段时间的目标' }}</button>
      <view v-if="periodOpen" class="card">
        <view class="meta">这段时间想怎样吃</view>
        <view class="chips">
          <button v-for="item in goals" :key="item.id" class="chip" :class="{ picked: periodDraft.goal === item.id }" @click="periodDraft.goal = item.id">{{ item.label }}</button>
        </view>
        <view class="row field-label"><text>开始</text><picker mode="date" :value="periodDraft.start" @change="periodDraft.start = $event.detail.value"><view class="small">{{ periodDraft.start }}　⌄</view></picker></view>
        <view class="row field-label"><text>结束</text><picker mode="date" :value="periodDraft.end" :start="periodDraft.start" @change="periodDraft.end = $event.detail.value"><view class="small">{{ periodDraft.end }}　⌄</view></picker></view>
        <button class="primary" @click="savePeriod">保存阶段目标</button>
      </view>
      <view v-if="periods.length" class="section">阶段目标</view>

      <view v-for="item in periods" :key="item.key" class="subline row">
        <view><view>{{ label(goals, item.goal) }}</view><view class="meta">{{ item.start }} 至 {{ item.end }}</view></view>
        <button class="small" @click="deletePeriod(item.key)">删除</button>
      </view>

    <button class="secondary" @click="go('record')">记录今天吃了什么</button>
    <button class="secondary" @click="go('profile?section=preferences')">调整饮食偏好</button>
  </view>
</template>
<script setup>
import GoalCards from '../components/GoalCards.vue'
import { ref } from 'vue'
import { onShow, onLoad } from '@dcloudio/uni-app'
import { go } from '../kitchen'
import { effectiveGoal, readGoalPeriods, removeGoalPeriod, saveGoalPeriod } from '../goal-periods'
import { shiftPlanDate, todayDate } from '../meal-plan'
import { currentRole } from '../roles'
import { readWellness, saveWellnessGoal, wellnessGoals } from '../wellness'
import { energyInput, estimateCurrentEnergy, saveCurrentEnergy } from '../energy'
import { clearTargetAdjustment } from '../target-adjustment'

const goals = wellnessGoals.filter(item => item.id !== 'RECOVERY')
const today = todayDate()
const data = ref({ goal: null, days: {} })
const periods = ref([])
const role = ref(currentRole())
const error = ref('')
const energy = ref(null)
const periodOpen = ref(false)
const periodDraft = ref({ goal: 'WEIGHT', start: today, end: shiftPlanDate(today, 6) })
const details = ref(false)
const effective = ref('BALANCE')
const label = (items, id) => items.find(item => item.id === id)?.label
const nutrients = [
  { id: 'proteinGrams', label: '蛋白质' }, { id: 'carbGrams', label: '碳水' },
  { id: 'fatGrams', label: '脂肪' }, { id: 'fiberGrams', label: '纤维' },
]
const missingHint = ref('')
const copySource = source => uni.setClipboardData({ data: source })
let revision = 0
async function refresh(save = false) {
  const version = ++revision
  energy.value = null
  error.value = ''
  try {
    role.value = currentRole()
    data.value = readWellness()
    periods.value = readGoalPeriods()
    effective.value = effectiveGoal(today)
    const input = energyInput()
    const missing = []
    if (!input.heightCm) missing.push('身高')
    if (!input.weightKg) missing.push('体重')
    if (!input.age) missing.push('年龄')
    if (!input.activityLevel && input.sedentary == null && input.averageSteps == null &&
        !input.dailyMovement && input.workoutsPerWeek == null) missing.push('日常活动')
    if (input.formulaSex === 'undisclosed') missing.push('生理性别')
    if (!input.special) missing.push('适用情况')
    missingHint.value = '补充' + missing.join('、') + '后即可查看每日营养目标。'
    const result = await estimateCurrentEnergy()
    if (version !== revision || role.value.id !== currentRole().id) return
    energy.value = result
    if (save && result.status === 'READY') await saveCurrentEnergy()
  } catch (e) { if (version === revision) error.value = e.message }
}
function load() { return refresh() }
async function update(change) {
  try {
    const before = effectiveGoal(today)
    change()
    if (effectiveGoal(today) !== before) clearTargetAdjustment()
    await refresh(true)
    if (!error.value) uni.showToast({ title: '饮食目标已更新', icon: 'none' })
  } catch (e) { error.value = e.message }
}
const chooseGoal = goal => update(() => saveWellnessGoal(goal))
const deletePeriod = key => update(() => removeGoalPeriod(key))
function savePeriod() {
  update(() => {
    saveGoalPeriod(periodDraft.value)
    periodOpen.value = false
  })
}
onLoad(params => { periodOpen.value = params.period === '1' })
onShow(load)
</script>
<style scoped>
.heading { font-size:48rpx; margin-bottom:10rpx }
.section { margin-top:28rpx }
.field-label { margin-top:22rpx }
.target { font-size:56rpx; font-weight:650; color:#365e40 }
.macro { display:grid; grid-template-columns:repeat(4,1fr); gap:10rpx; margin:22rpx 0; font-size:29rpx }
.source { overflow-wrap:anywhere; color:#41644a; margin-top:14rpx }
.primary { background:#42664c }
</style>
