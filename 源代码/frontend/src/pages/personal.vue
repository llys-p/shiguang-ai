<template>
  <view class="page">
    <view class="heading">我的</view>
    <view v-if="error" class="message">{{ error }}<button class="small retry" @click="load">重试</button></view>
    <template v-else>
      <view class="card role-card">
        <view class="row">
          <view class="role-main">
            <view class="avatar">{{ role.avatar }}</view>
            <view>
              <view class="title">{{ role.name }}</view>
              <view class="meta">{{ goalLabel }}<text v-if="servings"> · 常用 {{ servings }} 人份</text></view>
            </view>
          </view>
          <button class="small" @click="go('roles')">管理角色</button>
        </view>
        <view class="chips switch">
          <button
            v-for="item in roles"
            :key="item.id"
            class="chip"
            :class="{ picked: item.id === role.id }"
            @click="pickRole(item.id)"
          >
            {{ item.avatar }} {{ item.name }}
          </button>
        </view>
        <view class="meta">切换角色后，目标、忌口、身体数据、计划与记录都会换成该角色的；冰箱库存由全家共用。</view>
      </view>

      <view class="rows">
        <button class="link-row" @click="go('roles')">
          <view class="link-main">
            <view class="title">角色档案</view>
            <view class="meta">{{ roleSummary }}</view>
          </view>
          <text aria-hidden="true">›</text>
        </button>
        <button class="link-row" @click="go('goal')">
          <view class="link-main">
            <view class="title">饮食目标</view>
            <view class="meta">{{ goalSummary }}</view>
          </view>
          <text aria-hidden="true">›</text>
        </button>
        <button class="link-row" @click="go('record?date=' + today + '&tab=body')">
          <view class="link-main">
            <view class="title">身体数据</view>
            <view class="meta">{{ bodySummary }}</view>
          </view>
          <text aria-hidden="true">›</text>
        </button>
        <button class="link-row" @click="go('profile')">
          <view class="link-main">
            <view class="title">饮食偏好与忌口</view>
            <view class="meta">{{ profileSummary }}</view>
          </view>
          <text aria-hidden="true">›</text>
        </button>
        <button class="link-row" @click="go('library')">
          <view class="link-main"><view class="title">我的菜谱与收藏</view><view class="meta">查看收藏和自建菜谱</view></view>
          <text aria-hidden="true">›</text>
        </button>
        <button class="link-row" @click="go('ai-memory')">
          <view class="link-main">
            <view class="title">AI 记忆</view>
            <view class="meta">{{ memorySummary }}</view>
          </view>
          <text aria-hidden="true">›</text>
        </button>
        <button class="link-row" @click="go('dashboard')">
          <view class="link-main"><view class="title">饮食周报</view><view class="meta">回顾计划执行与实际记录</view></view>
          <text aria-hidden="true">›</text>
        </button>
        <button class="link-row" @click="go('settings')">
          <view class="link-main">
            <view class="title">个人设置与数据管理</view>
            <view class="meta">查看、导出或清除本机记录</view>
          </view>
          <text aria-hidden="true">›</text>
        </button>
        <button class="link-row" @click="go('api-settings')">
          <view class="link-main">
            <view class="title">API 设置</view>
            <view class="meta">{{ apiKeyConfigured ? '本机已填写 DeepSeek Key' : '填写 DeepSeek Key，启用 AI 建议' }}</view>
          </view>
          <text aria-hidden="true">›</text>
        </button>
      </view>

      <view class="meta foot">
        身体数据与过敏信息属于敏感个人信息，只保存在本机，不会随菜谱推荐发送给模型。
        添加其他家庭成员前，请先取得对方同意。
      </view>
    </template>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { getProfile, go } from '../kitchen'
import { latestWeight, readBodyProfile } from '../body-profile'
import { effectiveGoal, readGoalPeriods } from '../goal-periods'
import { todayDate } from '../meal-plan'
import { currentRole, readRoles, switchRole } from '../roles'
import { readWellness, wellnessGoals } from '../wellness'
import { hasAiKey } from '../ai-settings'
import { memoryCount } from '../ai-memory'

const today = todayDate()
const error = ref('')
const role = ref(currentRole())
const roles = ref([])
const profile = ref({ servings: 2, avoid: [], likes: [], dislikes: [] })
const body = ref({})
const periods = ref([])
const goal = ref('BALANCE')
const apiKeyConfigured = ref(false)
const memorySummary = ref('查看、停用或删除 AI 记住的偏好')
const goalLabel = computed(() => wellnessGoals.find((item) => item.id === goal.value)?.label || '均衡饮食')
const servings = computed(() => profile.value.servings)
const roleSummary = computed(() => {
  const budget = { '': '不记录预算', light: '简单省事', normal: '日常开销', free: '不太计较' }[role.value.budget] || '不记录预算'
  return role.value.habits ? budget + ' · ' + role.value.habits : budget + ' · 还没填写就餐习惯'
})
const goalSummary = computed(() => periods.value.length
  ? goalLabel.value + ' · 阶段目标 ' + periods.value.length + ' 个'
  : goalLabel.value + ' · 尚未设定阶段目标')
const bodySummary = computed(() => {
  const weight = latestWeight(body.value, readWellness(), today)
  const parts = []
  if (body.value.age) parts.push(body.value.age + ' 岁')
  if (body.value.heightCm) parts.push(body.value.heightCm + ' 厘米')
  if (weight) parts.push('体重 ' + weight.weightKg + ' 千克')
  return parts.length ? parts.join(' · ') : '还没有填写身体数据（可选）'
})
const profileSummary = computed(() => {
  const parts = ['常用 ' + profile.value.servings + ' 人份']
  parts.push(profile.value.avoid.length ? '忌口 ' + profile.value.avoid.length + ' 种' : '暂无长期忌口')
  if (profile.value.likes.length) parts.push('喜欢 ' + profile.value.likes.length + ' 种')
  return parts.join(' · ')
})

function load() {
  error.value = ''
  try {
    const data = readRoles()
    roles.value = data.items
    role.value = currentRole()
    profile.value = getProfile()
    body.value = readBodyProfile()
    periods.value = readGoalPeriods()
    goal.value = effectiveGoal(today)
    apiKeyConfigured.value = hasAiKey()
    try {
      const memories = memoryCount()
      memorySummary.value = memories.active ? '生效中 ' + memories.active + ' 条 · 点击查看或管理' : '还没有 AI 记忆，可在对话中直接告诉我偏好'
    } catch { memorySummary.value = '查看、停用或删除 AI 记住的偏好' }
  } catch (e) {
    error.value = e.message
  }
}
function pickRole(id) {
  try {
    if (id === role.value.id) return
    switchRole(id)
    load()
  } catch (e) {
    error.value = e.message
  }
}
onShow(load)
</script>
<style scoped>
.role-card { padding: 24rpx }
.role-main { display: flex; align-items: center; gap: 16rpx; min-width: 0 }
.avatar { width: 78rpx; height: 78rpx; border-radius: 50%; background: #f5e6d5; display: flex; align-items: center; justify-content: center; font-size: 40rpx; flex: none }
.switch { margin: 18rpx 0 10rpx }
.rows { margin-top: 20rpx }
.link-row { width: 100%; display: flex; align-items: center; justify-content: space-between; text-align: left; background: #fffcf6; border: 1px solid #ead8c2; border-radius: 18rpx; padding: 22rpx 24rpx; margin: 12rpx 0; color: #4b3a32; font: inherit; line-height: 1.45 }
.link-main { min-width: 0; flex: 1 }
.link-row .title { font-size: 31rpx }
.foot { margin-top: 26rpx }
.retry { margin-left: 12rpx }
</style>
