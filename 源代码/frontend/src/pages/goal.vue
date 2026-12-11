<template>
  <view class="page">
    <view class="heading">饮食目标</view>
    <view class="copy">长期目标会持续生效；也可以给某段时间单独设定目标，选菜时会优先按当天的目标参考。</view>
    <view v-if="error" class="message">{{ error }}<button class="small" @click="load">重试</button></view>
    <template v-else>
      <view class="section">长期目标 · {{ role.name }}</view>
      <view class="chips">
        <button
          v-for="goal in goals"
          :key="goal.id"
          class="chip"
          :class="{ picked: data.goal === goal.id }"
          @click="chooseGoal(goal.id)"
        >
          {{ goal.label }}
        </button>
      </view>
      <view class="meta field-label">当前生效：{{ goalLabel }}（阶段目标优先于长期目标）</view>
      <view v-if="energy" class="card"><view class="section first">目标预览</view><view v-if="energy.targetKcal">预计总消耗 {{ energy.tdeeKcal }} 千卡／日 · 初始目标 {{ energy.targetKcal }} 千卡／日</view><view v-if="energy.proteinGrams" class="meta">蛋白质 {{ energy.proteinGrams }} g · 碳水 {{ energy.carbGrams }} g · 脂肪 {{ energy.fatGrams }} g · 纤维 {{ energy.fiberGrams }} g</view><view v-for="note in energy.notes || []" :key="note" class="meta">{{ note }}</view></view>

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
      <view class="section">已设定的阶段目标</view>
      <view v-if="!periods.length" class="message">还没有阶段目标。最长可设定 90 天。</view>
      <view v-for="item in periods" :key="item.key" class="subline row">
        <view><view>{{ label(goals, item.goal) }}</view><view class="meta">{{ item.start }} 至 {{ item.end }}</view></view>
        <button class="small" @click="deletePeriod(item.key)">删除</button>
      </view>

      <button class="secondary" @click="go('ai-meal')">按当前目标推荐菜谱</button>
      <button class="secondary" @click="go('record')">记录饮食并生成今日建议</button>
      <button class="secondary" @click="go('profile')">调整人数、厨具与忌口</button>
      <view class="meta">营养目标由后端成人预测公式计算，版本按角色保留；患病、孕哺等情况不自动给出处方。</view>
    </template>
  </view>
</template>
<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { go } from '../kitchen'
import { effectiveGoal, readGoalPeriods, removeGoalPeriod, saveGoalPeriod } from '../goal-periods'
import { shiftPlanDate, todayDate } from '../meal-plan'
import { currentRole } from '../roles'
import { readWellness, saveWellnessGoal, wellnessGoals } from '../wellness'
import { estimateCurrentEnergy, saveCurrentEnergy } from '../energy'
import { clearTargetAdjustment } from '../target-adjustment'

const goals = wellnessGoals
const today = todayDate()
const data = ref({ goal: null, days: {} })
const periods = ref([])
const role = ref(currentRole())
const error = ref('')
const energy = ref(null)
const periodOpen = ref(false)
const periodDraft = ref({ goal: 'WEIGHT', start: today, end: shiftPlanDate(today, 6) })
const goalLabel = ref('均衡饮食')
const label = (items, id) => items.find((item) => item.id === id)?.label || id

async function load() {
  try {
    data.value = readWellness()
    periods.value = readGoalPeriods()
    role.value = currentRole()
    goalLabel.value = label(goals, effectiveGoal(today))
    error.value = ''
    energy.value = await estimateCurrentEnergy()
  } catch (e) { error.value = e.message }
}
async function chooseGoal(goal) {
  try { const before = effectiveGoal(today); data.value = saveWellnessGoal(goal); if (effectiveGoal(today) !== before) clearTargetAdjustment(); goalLabel.value = label(goals, effectiveGoal(today)); await saveCurrentEnergy(); energy.value = await estimateCurrentEnergy() }
  catch (e) { error.value = e.message }
}
async function savePeriod() {
  try {
    const before = effectiveGoal(today)
    periods.value = saveGoalPeriod(periodDraft.value)
    if (effectiveGoal(today) !== before) clearTargetAdjustment()
    periodOpen.value = false
    goalLabel.value = label(goals, effectiveGoal(today))
    await saveCurrentEnergy(); energy.value = await estimateCurrentEnergy()
    uni.showToast({ title: '阶段目标已保存', icon: 'none' })
  } catch (e) { uni.showToast({ title: e.message, icon: 'none' }) }
}
async function deletePeriod(key) {
  try { const before = effectiveGoal(today); periods.value = removeGoalPeriod(key); if (effectiveGoal(today) !== before) clearTargetAdjustment(); goalLabel.value = label(goals, effectiveGoal(today)); await saveCurrentEnergy(); energy.value = await estimateCurrentEnergy() }
  catch (e) { error.value = e.message }
}
onShow(load)
</script>
<style scoped>
.field-label { margin-top: 22rpx }
</style>
