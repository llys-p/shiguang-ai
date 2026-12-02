<template>
  <view class="inventory"><view class="head"><view><text class="eyebrow">库存变更草案</text><view class="title">{{ title }}</view></view><text class="pending">待确认</text></view>
    <view v-if="rows.length" class="rows"><view v-for="(row, index) in rows" :key="row.key || index" class="row"><view class="row-main"><text class="name">{{ row.name }}</text><text class="mode">{{ row.mode }}</text></view><view class="amounts"><text>{{ row.current }}g</text><text class="arrow">→</text><text class="next">{{ row.next }}g</text></view></view></view>
    <view v-else class="empty">暂未收到可核对的库存变更明细。</view><view v-if="summary" class="summary">{{ summary }}</view><view class="notice">这是变更预览；确认前不会自动修改冰箱库存。</view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const clean = (value, max = 80) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const grams = value => { const n = Number(value); return Number.isFinite(n) && n >= 0 && n <= 50000 ? Math.round(n) : null }
const rows = computed(() => {
  const data = props.block.data && typeof props.block.data === 'object' ? props.block.data : props.block
  const source = Array.isArray(data.changes) ? data.changes : Array.isArray(data.items) ? data.items : [data]
  return source.map((item, index) => {
    const current = grams(item?.currentGrams ?? item?.current)
    const next = grams(item?.resultGrams ?? item?.newGrams ?? item?.next)
    const mode = item?.mode === 'ADD' ? '增加' : item?.mode === 'SET' ? '设置为' : clean(item?.mode, 24)
    return { key: clean(item?.ingredientId ?? item?.id, 60) || String(index), name: clean(item?.name || item?.ingredientName, 60), current, next, mode }
  }).filter(row => row.name && row.current !== null && row.next !== null).slice(0, 30)
})
const data = computed(() => props.block.data && typeof props.block.data === 'object' ? props.block.data : props.block)
const title = computed(() => clean(data.value.title, 60) || '冰箱库存调整')
const summary = computed(() => clean(data.value.summary || data.value.description, 240))
</script>
<style scoped>
.inventory{margin:18rpx 0;padding:22rpx;border:1px solid #d9e3e6;border-radius:22rpx;background:#f4f9fa}.head{display:flex;justify-content:space-between;gap:12rpx;align-items:flex-start}.eyebrow{display:block;color:#768f94;font-size:21rpx;letter-spacing:1rpx}.title{margin-top:3rpx;color:#35565b;font-size:31rpx;font-weight:700}.pending{padding:5rpx 11rpx;border-radius:99rpx;background:#e0ecee;color:#5c7b81;font-size:20rpx}.rows{margin-top:16rpx}.row{display:flex;align-items:center;justify-content:space-between;gap:12rpx;padding:12rpx 0;border-top:1px solid #dce8e9}.row-main{min-width:0;flex:1}.name{display:block;color:#405e61;font-size:25rpx}.mode{display:block;margin-top:2rpx;color:#84999c;font-size:20rpx}.amounts{display:flex;align-items:center;gap:8rpx;color:#6a8487;font-size:23rpx;white-space:nowrap}.arrow{color:#97aaab}.next{color:#3e7772;font-weight:700}.summary{margin-top:13rpx;color:#60797b;font-size:23rpx;line-height:1.55}.notice,.empty{margin-top:13rpx;color:#7e9597;font-size:21rpx;line-height:1.5}.notice{padding-top:12rpx;border-top:1px solid #dce8e9}
</style>
