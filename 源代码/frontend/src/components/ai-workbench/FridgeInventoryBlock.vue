<template>
  <view class="fridge">
    <view class="head"><view><text class="eyebrow">冰箱库存</text><view class="title">{{ title || '当前可用食材' }}</view></view><text v-if="data.summary" class="summary">{{ data.summary }}</text></view>
    <view v-if="rows.length" class="rows">
      <view v-for="(row, index) in rows" :key="index" class="row">
        <text class="name">{{ row.name }}</text>
        <text class="grams">{{ row.grams }}g</text>
        <text v-if="row.custom" class="tag">自定义</text>
      </view>
    </view>
    <view v-else class="empty">当前没有记录冰箱食材；可以到冰箱页添加，或拍照识别后确认入库。</view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const clean = (value, max = 40) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const grams = value => { const n = Number(value); return Number.isFinite(n) && n > 0 && n <= 50000 ? Math.round(n) : null }
const data = computed(() => props.block.data && typeof props.block.data === 'object' ? props.block.data : {})
const title = computed(() => clean(props.block.title, 40))
const rows = computed(() => {
  const catalog = (Array.isArray(data.value.items) ? data.value.items : []).map(item => ({ name: clean(item?.name), grams: grams(item?.grams), custom: false }))
  const custom = (Array.isArray(data.value.custom) ? data.value.custom : []).map(item => ({ name: clean(item?.name), grams: grams(item?.grams), custom: true }))
  return [...catalog, ...custom].filter(row => row.name && row.grams !== null).slice(0, 30)
})
</script>
<style scoped>
.fridge { margin: 16rpx 0; padding: 20rpx; border: 1px solid #d9e4d3; border-radius: 22rpx; background: #fbfdf8; }
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12rpx; }
.eyebrow { display: block; color: #7f937c; font-size: 20rpx; letter-spacing: 1rpx; }
.title { margin-top: 2rpx; color: #31553b; font-size: 28rpx; font-weight: 700; }
.summary { flex: none; color: #6f866c; font-size: 21rpx; padding-top: 4rpx; }
.rows { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 14rpx; }
.row { display: flex; align-items: center; gap: 8rpx; padding: 8rpx 14rpx; border-radius: 99rpx; background: #eef5e9; }
.name { color: #3c5e43; font-size: 24rpx; }
.grams { color: #6d8a6c; font-size: 22rpx; }
.tag { padding: 1rpx 8rpx; border-radius: 99rpx; background: #e7e0cd; color: #7d6c47; font-size: 18rpx; }
.empty { margin-top: 12rpx; color: #7e917c; font-size: 23rpx; line-height: 1.5; }
</style>