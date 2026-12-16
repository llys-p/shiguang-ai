<template>
  <view class="nutrition">
    <view class="head"><text class="eyebrow">今日饮食</text><text class="title">实际记录的重量</text></view>
    <view v-if="general.length" class="groups">
      <view v-for="row in general" :key="row.label" class="group">
        <text class="gname">{{ row.label }}</text>
        <text class="ggrams">{{ row.grams }}g</text>
      </view>
    </view>
    <view v-else class="empty">今天还没有饮食记录。</view>
    <view v-if="data.note" class="note">{{ data.note }}</view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const labels = { STAPLE: '主食', VEGETABLE: '蔬菜', FRUIT: '水果', PROTEIN: '蛋白质', DAIRY: '奶类', OTHER: '其他' }
const data = computed(() => props.block.data && typeof props.block.data === 'object' ? props.block.data : {})
const general = computed(() => {
  const totals = data.value.groupTotals && typeof data.value.groupTotals === 'object' ? data.value.groupTotals : {}
  return Object.entries(totals).map(([key, value]) => ({ label: labels[key] || key, grams: Math.max(0, Math.round(Number(value) || 0)) }))
    .filter(row => row.grams > 0).slice(0, 8)
})
</script>
<style scoped>
.nutrition { margin: 16rpx 0; padding: 20rpx; border: 1px solid #e4e0cf; border-radius: 22rpx; background: #fffdf6; }
.head { display: flex; align-items: baseline; gap: 10rpx; }
.eyebrow { color: #8b8263; font-size: 20rpx; letter-spacing: 1rpx; }
.title { color: #4b5a3f; font-size: 27rpx; font-weight: 700; }
.groups { display: flex; flex-wrap: wrap; gap: 10rpx; margin-top: 14rpx; }
.group { display: flex; align-items: center; gap: 8rpx; padding: 8rpx 14rpx; border-radius: 99rpx; background: #f3f1e4; }
.gname { color: #566150; font-size: 23rpx; }
.ggrams { color: #3f6a4a; font-size: 23rpx; font-weight: 650; }
.note { margin-top: 12rpx; color: #8a856d; font-size: 21rpx; line-height: 1.5; }
.empty { margin-top: 12rpx; color: #8a856d; font-size: 23rpx; }
</style>