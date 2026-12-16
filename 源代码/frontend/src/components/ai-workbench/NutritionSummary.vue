<template>
  <view class="panel">
    <view class="title">今日营养参考</view>
    <view v-if="energy?.status === 'READY'">每日预计消耗 {{ energy.tdeeKcal }} kcal／日 · 今日摄入目标 {{ energy.targetKcal }} kcal</view>
    <view v-else-if="energy?.status === 'UNSUPPORTED'" class="muted">{{ energy.notes.join(' ') }}</view>
    <view v-if="actual?.complete">已记录约 {{ actual.total.kcal }} kcal · 蛋白质 {{ actual.total.protein }} g · 碳水 {{ actual.total.carbs }} g · 脂肪 {{ actual.total.fat }} g</view>
    <view v-else-if="actual?.listedItems" class="muted">还有 {{ actual.listedItems - actual.coveredItems }} 项食物待补充营养信息</view>
    <view v-else class="muted">今天还没有饮食记录。</view>
    <button class="muted details" @click="open = !open">{{ open ? '收起' : '查看计算依据' }}</button>
    <view v-if="open" class="muted">
      <view v-if="actual?.missing?.length">{{ actual.missing.join('、') }}</view>
      <view>按已记录份量和 USDA 食材成分估算。用油量、品牌和烹饪方式都会影响结果。</view>
      <view v-for="note in energy?.status === 'READY' ? energy.notes : []" :key="note">{{ note }}</view>
    </view>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
const open = ref(false)
const props = defineProps({ block: { type: Object, required: true } })
const energy = computed(() => props.block?.data?.energy)
const actual = computed(() => props.block?.data?.actual)
</script>
<style scoped>
.details { margin: 0; padding: 8rpx 0; background: transparent; font-size: 23rpx; text-align: left }
.panel { padding: 16rpx; margin: 14rpx 0; border: 1px solid #e7d9c7; border-radius: 16rpx; background: #fffcf6; color: #4b3a32; font-size: 23rpx; line-height: 1.6 }
.title { font-weight: 700; font-size: 26rpx }
.muted { color: #826b5c; margin-top: 6rpx }
</style>
