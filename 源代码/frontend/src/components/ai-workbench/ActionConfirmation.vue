<template>
  <view class="confirm">
    <view class="confirm-icon">{{ done ? '✓' : '✦' }}</view>
    <view class="confirm-copy">
      <text class="confirm-label">{{ statusLabel }}</text>
      <view>{{ proposal.label || proposal.summary || '请核对这项修改' }}</view>
      <text v-if="failed" class="confirm-note">{{ proposal.error || '请重新生成后再确认。' }}</text>
    </view>
    <view v-if="!cancelled">
      <button class="confirm-btn" :disabled="done || busy" @click="emit('confirm', proposal)">{{ done ? '已确认' : busy ? '处理中' : '确认' }}</button>
      <button v-if="isProfile && proposal.status === 'pending'" class="skip" @click="emit('cancel', proposal)">暂不</button>
    </view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const emit = defineEmits(['confirm', 'cancel'])
const proposal = computed(() => props.block.proposal || {})
const isProfile = computed(() => proposal.value.type === 'profile_update')
const done = computed(() => proposal.value.status === 'executed' || !!proposal.value.receipt)
const cancelled = computed(() => proposal.value.status === 'cancelled')
const failed = computed(() => proposal.value.status === 'failed')
const busy = computed(() => proposal.value.status === 'executing')
const statusLabel = computed(() => {
  if (done.value) return isProfile.value ? '档案已更新' : '已执行'
  if (cancelled.value) return '已跳过'
  return failed.value ? '未保存' : '待你确认'
})
</script>
<style scoped>
.skip { padding: 10rpx; margin: 0; font-size: 23rpx; color: #755943; background: transparent }
.skip::after { border: none }
.confirm{display:flex;align-items:center;gap:14rpx;margin:16rpx 0;padding:20rpx;border-radius:20rpx;background:#fff4e7;border:1px solid #f0d8b9;color:#704c2e}.confirm-icon{font-size:32rpx}.confirm-copy{min-width:0;flex:1;font-size:25rpx;line-height:1.45}.confirm-label,.confirm-note{display:block;font-size:20rpx;color:#967554}.confirm-btn{margin:0;padding:13rpx 17rpx;border-radius:12rpx;background:#9b633b;color:#fff;font-size:23rpx}</style>
