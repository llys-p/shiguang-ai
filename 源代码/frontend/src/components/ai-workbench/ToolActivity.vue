<template>
  <view class="tool-activity">
    <view class="head"><text class="eyebrow">查询过程</text><text class="title">{{ title || '已完成的查询' }}</text></view>
    <view v-for="(step, index) in steps" :key="index" class="step">
      <text class="dot" :class="{ failed: !step.ok }">{{ step.ok ? '✓' : '!' }}</text>
      <text class="label">{{ step.label || step.tool }}</text>
      <text class="meta">{{ step.ok ? (step.durationMs + ' ms') : (step.error || '未完成') }}</text>
    </view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const clean = (value, max = 40) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const steps = computed(() => {
  const source = Array.isArray(props.block.data) ? props.block.data : Array.isArray(props.block.steps) ? props.block.steps : []
  return source.filter(item => item && typeof item === 'object' && typeof item.tool === 'string')
    .slice(0, 8)
    .map(item => ({
      tool: clean(item.tool, 40),
      label: clean(item.label, 40) || clean(item.tool, 40),
      ok: item.ok !== false,
      durationMs: Number.isFinite(Number(item.durationMs)) ? Math.max(0, Math.round(Number(item.durationMs))) : 0,
      error: clean(item.error, 40),
    }))
})
const title = computed(() => clean(props.block.title, 40))
</script>
<style scoped>
.tool-activity { margin: 12rpx 0; padding: 16rpx 18rpx; border: 1px dashed #d3e0cf; border-radius: 18rpx; background: #f5f8f1; }
.head { display: flex; align-items: baseline; gap: 10rpx; margin-bottom: 6rpx; }
.eyebrow { color: #7d9279; font-size: 20rpx; letter-spacing: 1rpx; }
.title { color: #4b684e; font-size: 23rpx; font-weight: 650; }
.step { display: flex; align-items: center; gap: 10rpx; padding: 5rpx 0; color: #516b52; font-size: 23rpx; line-height: 1.4; }
.dot { display: inline-flex; align-items: center; justify-content: center; width: 30rpx; height: 30rpx; flex: none; border-radius: 50%; background: #dcebd6; color: #3f7345; font-size: 19rpx; }
.dot.failed { background: #f7e2d6; color: #9a5a39; }
.label { flex: 1; min-width: 0; }
.meta { flex: none; color: #8a9a85; font-size: 20rpx; }
</style>