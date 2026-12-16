<template>
  <view class="calibration">
    <view class="title">近四周能量复核</view>
    <view v-if="current?.active" class="current">已确认目标 {{ current.baselineTarget }} → {{ current.confirmedTarget }} kcal/日</view>
    <view v-else class="muted">当前沿用身体档案的预测目标</view>
    <template v-if="latest">
      <view class="row">观察 {{ latest.quality?.observationDays || 0 }} 天 · 全天完整且可核算 {{ latest.quality?.nutritionCoveredDays || 0 }} 天</view>
      <button class="foot" @click="open = !open">{{ open ? '收起依据' : '查看计算依据' }}</button>
      <template v-if="open">
      <view class="row">每日预计消耗 {{ latest.originalPredictedTdee ?? '—' }} kcal/日</view>
      <view class="row">趋势估算 {{ latest.exploratoryTdeeLow == null ? '再记录几天即可查看' : latest.exploratoryTdeeLow + '–' + latest.exploratoryTdeeHigh + ' kcal/日（探索区间）' }}</view>
      <view class="reason">{{ latest.reason }}</view>
      <view v-if="latest.quality?.gaps?.length" class="muted">不足：{{ latest.quality.gaps.slice(0, 3).join('；') }}</view>
      </template>
      <view v-if="latest.status === 'PROPOSED' && latestDecision === 'PENDING'" class="muted">调整建议 {{ latest.previousTarget }} → {{ latest.proposedTarget }} kcal/日；请到「身体趋势」查看依据并确认。</view>
    </template>
    <view v-else class="muted">连续记录饮食、体重和活动后，到「身体趋势」查看建议。</view>

  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
const open = ref(false)
const props = defineProps({ block: { type: Object, required: true } })
const current = computed(() => props.block.data?.current)
const latest = computed(() => props.block.data?.history?.[0]?.review)
const latestDecision = computed(() => props.block.data?.history?.[0]?.decision)
</script>
<style scoped>
.calibration{padding:22rpx;border:1px solid #d8e3d1;border-radius:20rpx;background:#f7faf2;color:#4f5548;font-size:24rpx;line-height:1.6}.title{font-size:27rpx;font-weight:700;color:#45674a}.current{font-size:26rpx;font-weight:700;margin:12rpx 0}.row,.reason,.muted{margin:9rpx 0}.muted,.foot{color:#746f63}.foot{border-top:1px solid #dce5d5;padding-top:12rpx;margin-top:14rpx;font-size:21rpx}
</style>
