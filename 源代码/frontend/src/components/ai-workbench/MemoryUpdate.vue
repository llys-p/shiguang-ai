<template>
  <view class="memory-update">
    <view class="head"><text class="memory-icon">🌱</text><view><text class="eyebrow">AI 记忆</text><view class="title">{{ title || '已记住这些信息' }}</view></view></view>
    <view v-for="(item, index) in items" :key="index" class="item">
      <text class="type">{{ typeLabel(item.type) }}</text>
      <text class="content">{{ item.content }}</text>
      <text v-if="item.expiresAt" class="temp">临时 · 有效至 {{ item.expiresAt }}</text>
    </view>
    <view class="notice">可以在「我的 → AI 记忆」查看、停用或删除；临时需求不会变成长期偏好。</view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
import { memoryTypeLabel } from '../../ai-memory'
const props = defineProps({ block: { type: Object, required: true } })
const clean = (value, max = 120) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const items = computed(() => {
  const source = Array.isArray(props.block.data) ? props.block.data : Array.isArray(props.block.items) ? props.block.items : []
  return source.filter(item => item && typeof item === 'object' && clean(item.content))
    .slice(0, 8)
    .map(item => ({ type: clean(item.type, 30), content: clean(item.content), expiresAt: clean(item.expiresAt, 10) || null }))
})
const title = computed(() => clean(props.block.title, 40))
const typeLabel = memoryTypeLabel
</script>
<style scoped>
.memory-update { margin: 16rpx 0; padding: 20rpx; border: 1px solid #d9e5d2; border-radius: 22rpx; background: #f4f9ef; }
.head { display: flex; align-items: center; gap: 12rpx; margin-bottom: 10rpx; }
.memory-icon { font-size: 34rpx; }
.eyebrow { display: block; color: #7b9374; font-size: 20rpx; letter-spacing: 1rpx; }
.title { color: #35583c; font-size: 27rpx; font-weight: 700; }
.item { display: flex; flex-wrap: wrap; align-items: center; gap: 8rpx; padding: 10rpx 0; border-top: 1px solid #e1ecdb; }
.type { padding: 3rpx 10rpx; border-radius: 99rpx; background: #e2efdc; color: #46714a; font-size: 20rpx; }
.content { color: #36533c; font-size: 25rpx; line-height: 1.45; }
.temp { color: #8a7a55; font-size: 20rpx; }
.notice { margin-top: 10rpx; color: #7c8d77; font-size: 21rpx; line-height: 1.5; }
</style>