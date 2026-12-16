<template>
  <view class="page">
    <view class="heading">个人设置与数据管理</view>
    <view v-if="error" class="message">{{ error }}</view>
    <view v-if="notice" class="message">{{ notice }}</view>

    <button class="small" @click="showPrivacy = !showPrivacy">{{ showPrivacy ? '收起说明' : '数据与隐私说明' }}</button>
    <view v-if="showPrivacy" class="card">
      <view class="copy">饮食和身体记录按角色分开，冰箱由全家共用。部分计划、收藏和目标会保存在服务端。清除缓存可能导致本机记录或访问凭证丢失。</view>
      <view class="copy">使用 AI 时，提问内容、相关档案、饮食和训练摘要、库存等可能发送给所选模型。请避免输入敏感信息。</view>
    </view>

    <view class="section">当前角色 · {{ role.name }}</view>
    <view class="card">
      <view class="subline row"><text>饮食目标</text><text class="meta">{{ goalLabel }} · 阶段目标 {{ goalCount }} 个</text></view>
      <view class="subline row"><text>身体数据</text><text class="meta">{{ hasBody ? '已填写，可在记录页查看或删除' : '未填写' }}</text></view>
      <view class="subline row"><text>计划与记录</text><text class="meta">{{ planCount }} 条计划 · {{ diaryDays }} 天饮食记录</text></view>
      <button class="secondary" @click="go('record?tab=body')">查看或删除身体记录</button>
      <button class="secondary" @click="go('profile')">修改身体基础资料与忌口</button>
    </view>

    <view class="section">导出与清除</view>
    <button class="secondary" @click="exportData">复制当前角色的备份</button>
    <view class="meta">导出内容只包含本机存储的角色私有数据，可用于备份；不含冰箱库存。</view>
    <button class="danger" @click="clearData">清除当前角色的记录与计划</button>
    <view class="meta">只清除当前角色的饮食记录、身体记录、计划和收藏，角色本身与其他角色不受影响。</view>

    <view class="section">角色管理</view>
    <button class="secondary" @click="go('roles')">管理角色、切换与删除</button>
    <view class="meta">删除普通角色会同时删除它在本机的数据；默认角色「我」不可删除。</view>

  </view>
</template>
<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { go } from '../kitchen'
import { effectiveGoal, readGoalPeriods } from '../goal-periods'
import { getPlanEntries, todayDate } from '../meal-plan'
import { clearRoleData, currentRole, exportRoleData } from '../roles'
import { readBodyProfile } from '../body-profile'
import { readWellness, wellnessGoals } from '../wellness'

const showPrivacy = ref(false)

const today = todayDate()
const role = ref(currentRole())
const error = ref('')
const notice = ref('')
const goalLabel = ref('')
const hasBody = ref(false)
const planCount = ref(0)
const diaryDays = ref(0)
const goalCount = ref(0)

function load() {
  try {
    role.value = currentRole()
    goalLabel.value = wellnessGoals.find((item) => item.id === effectiveGoal(today))?.label || '均衡饮食'
    const body = readBodyProfile()
    hasBody.value = Boolean(body.age || body.heightCm || body.weightKg)
    planCount.value = getPlanEntries().length
    diaryDays.value = Object.values(readWellness().days || {}).filter((day) => (day.foods || []).length).length
    goalCount.value = readGoalPeriods().length
    error.value = ''
  } catch (e) { error.value = e.message }
}
function exportData() {
  try {
    const payload = exportRoleData()
    const text = JSON.stringify(payload, null, 2)
    uni.setClipboardData({
      data: text,
      success: () => { notice.value = '已复制当前角色数据（' + role.value.name + '）。' },
      fail: () => { notice.value = '复制失败，请检查剪贴板权限。' },
    })
  } catch (e) { error.value = e.message }
}
function clearData() {
  uni.showModal({
    title: '清除本机记录',
    content: '将清除「' + role.value.name + '」的饮食记录、身体记录、计划与收藏，无法恢复。',
    cancelText: '取消',
    confirmText: '清除',
    confirmColor: '#a74b28',
    success: ({ confirm }) => {
      if (!confirm) return
      try {
        clearRoleData()
        load()
        notice.value = '已清除当前角色的记录与计划。'
      } catch (e) { error.value = e.message }
    },
  })
}
onShow(load)
</script>
<style scoped>
.foot { margin-top: 26rpx }
.danger {
  width: 100%;
  margin: 18rpx 0;
  padding: 24rpx 28rpx;
  border-radius: 16rpx;
  background: #f6e7dd;
  color: #a74b28;
  font: inherit;
  font-weight: 650;
  border: 1px solid #e4c9b8;
}
</style>
