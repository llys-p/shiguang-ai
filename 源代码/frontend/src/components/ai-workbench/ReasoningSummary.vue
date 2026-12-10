<template>
  <view class="block reasoning">
    <button class="reason-head" @click="open = !open">
      <view><text class="eyebrow">食光 · 推荐依据</text><view class="block-title">{{ block.title || '推荐分析' }}</view></view>
      <text class="fold">{{ open ? '收起 ︿' : '展开 ﹀' }}</text>
    </button>
    <view v-if="open" class="reason-lines">
      <view v-for="(line, index) in lines" :key="index" class="reason-line"><text class="dot">✓</text><text>{{ line }}</text></view>
      <view class="reason-note">展示的是本次使用的数据与筛选步骤，不包含模型内部推理。</view>
    </view>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const open = ref(false)
const lines = computed(() => Array.isArray(props.block.content) ? props.block.content.filter(x => typeof x === 'string').slice(0, 12) : [])
</script>
<style scoped>
.block { margin: 16rpx 0; border-radius: 22rpx; overflow: hidden; background: #fbf2e8; border: 1px solid #f2e5d5 }
.reason-head { display: flex; width: 100%; padding: 22rpx 24rpx; margin: 0; background: transparent; color: #4b3a32; text-align: left; align-items: center; justify-content: space-between; font: inherit }
.eyebrow { font-size: 21rpx; letter-spacing: 1rpx; color: #785d4e }.block-title { margin-top: 3rpx; font-size: 30rpx; font-weight: 700 }.fold { font-size: 24rpx; color: #785d4e }
.reason-lines { padding: 0 24rpx 22rpx }.reason-line { display: flex; gap: 12rpx; padding: 9rpx 0; font-size: 26rpx; line-height: 1.55; color: #4b3a32 }.dot { color: #785d4e; font-weight: 700 }.reason-note { margin-top: 10rpx; padding-top: 13rpx; border-top: 1px solid #f2e5d5; font-size: 22rpx; line-height: 1.5; color: #785d4e }
</style>
