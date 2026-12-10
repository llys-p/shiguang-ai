<template>
  <view class="goal goal-preview"><view class="head"><view><text class="eyebrow">饮食目标草案</text><view class="title">{{ title }}</view></view><text class="pending">待确认</text></view>
    <view class="change"><view class="state"><text class="state-label">当前目标</text><text class="state-value">{{ goalLabel(currentGoal) }}</text></view><text class="arrow">→</text><view class="state"><text class="state-label">调整为</text><text class="state-value next">{{ goalLabel(nextGoal) }}</text></view></view>
    <view v-if="period" class="period">{{ period }}</view><view class="notice">这是目标调整预览；确认前不会修改当前角色的饮食目标。</view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const data = computed(() => props.block.data && typeof props.block.data === 'object' ? props.block.data : {})
const allowed = new Set(['BALANCE', 'FITNESS', 'WEIGHT', 'RECOVERY'])
const goal = value => typeof value === 'string' && allowed.has(value) ? value : ''
const labels = { BALANCE: '均衡饮食', FITNESS: '健身训练', WEIGHT: '体重管理', RECOVERY: '病后护理' }
const currentGoal = computed(() => goal(data.value.currentGoal))
const nextGoal = computed(() => goal(data.value.goal))
const title = computed(() => data.value.mode === 'SET' ? '调整饮食目标' : '饮食目标调整')
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''
const period = computed(() => { const start = validDate(data.value.start), end = validDate(data.value.end); return start && end ? `阶段：${start} 至 ${end}` : start ? `开始日期：${start}` : end ? `结束日期：${end}` : '' })
function goalLabel(value) { return labels[value] || '未设置' }
</script>
<style scoped>
.goal{margin:18rpx 0;padding:22rpx;border:1px solid #f2e5d5;border-radius:22rpx;background:#fbf2e8}.head{display:flex;justify-content:space-between;gap:12rpx;align-items:flex-start}.eyebrow{display:block;color:#8c6c58;font-size:21rpx;letter-spacing:1rpx}.title{margin-top:3rpx;color:#785d4e;font-size:31rpx;font-weight:700}.pending{padding:5rpx 11rpx;border-radius:99rpx;background:#f2e5d5;color:#785d4e;font-size:20rpx}.change{display:flex;align-items:center;justify-content:center;gap:20rpx;margin-top:19rpx;padding:17rpx 12rpx;border-radius:16rpx;background:#fffcf6}.state{min-width:0;flex:1;text-align:center}.state-label,.state-value{display:block}.state-label{color:#8c6c58;font-size:21rpx}.state-value{margin-top:5rpx;color:#785d4e;font-size:26rpx;font-weight:650}.state-value.next{color:#785d4e}.arrow{color:#8c6c58;font-size:29rpx}.period{margin-top:13rpx;color:#785d4e;font-size:22rpx}.notice{margin-top:13rpx;padding-top:12rpx;border-top:1px solid #f2e5d5;color:#8c6c58;font-size:21rpx;line-height:1.5}
</style>
