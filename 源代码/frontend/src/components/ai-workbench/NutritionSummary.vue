<template>
  <view class="panel">
    <view class="title">后端核算的今日营养</view>
    <view v-if="energy?.status === 'READY'">预计总消耗 {{ energy.tdeeKcal }} kcal／日 · 今日摄入目标 {{ energy.targetKcal }} kcal</view>
    <view v-else class="muted">{{ energy?.notes?.[0] || '身体资料不足，暂不生成能量目标。' }}</view>
    <view v-if="actual?.complete">实际已记录 {{ actual.total.kcal }} kcal · 蛋白质 {{ actual.total.protein }} g · 碳水 {{ actual.total.carbs }} g · 脂肪 {{ actual.total.fat }} g</view>
    <view v-else-if="actual?.listedItems" class="muted">实际记录 {{ actual.coveredItems }}/{{ actual.listedItems }} 项可核算；未覆盖 {{ actual.missing.join('、') }}，不能计算准确剩余量。</view>
    <view v-else class="muted">今天尚无实际饮食记录。计划中的菜不会算作已吃。</view>
    <view class="muted">成人预测值与 USDA 食材成分均为估算；烹调油、品牌和入口份量会影响结果。</view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const energy = computed(() => props.block?.data?.energy)
const actual = computed(() => props.block?.data?.actual)
</script>
<style scoped>
.panel { padding: 16rpx; margin: 14rpx 0; border: 1px solid #e7d9c7; border-radius: 16rpx; background: #fffcf6; color: #4b3a32; font-size: 23rpx; line-height: 1.6 }
.title { font-weight: 700; font-size: 26rpx }
.muted { color: #826b5c; margin-top: 6rpx }
</style>
