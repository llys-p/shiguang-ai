<template>
  <view class="shopping"><view class="shopping-head"><view><text class="eyebrow">缺料汇总</text><view class="title">{{ title }}</view></view><text v-if="items.length" class="count">{{ items.length }} 项</text></view>
  <view v-if="items.length" class="item-list"><view v-for="(item, index) in items" :key="item.key || index" class="item"><view class="checkbox" /><view class="item-name"><text>{{ item.name }}</text><text v-if="item.detail" class="detail">{{ item.detail }}</text></view><text v-if="item.buyGrams" class="amount">买 {{ item.buyGrams }}g</text></view></view>
    <view v-else class="empty">当前没有可核对的缺料明细。</view>
    <view v-if="summary" class="summary">{{ summary }}</view><view class="notice">采购清单仅供核对，不会自动修改冰箱库存。</view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const clean = (value, max = 60) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const items = computed(() => {
  const source = Array.isArray(props.block.items) ? props.block.items : Array.isArray(props.block.ingredients) ? props.block.ingredients : Array.isArray(props.block.missingIngredients) ? props.block.missingIngredients : []
  return source.map((item, index) => {
    const safeNumber = value => { const number = Number(value); return Number.isFinite(number) && number > 0 && number <= 50000 ? Math.round(number) : 0 }
    const requiredGrams = safeNumber(item?.requiredGrams ?? item?.grams ?? item?.amount)
    const stockGrams = safeNumber(item?.stockGrams)
    const buyGrams = safeNumber(item?.buyGrams ?? item?.grams ?? item?.amount)
    const detail = requiredGrams && stockGrams ? `需 ${requiredGrams}g · 库存 ${stockGrams}g` : requiredGrams ? `需 ${requiredGrams}g` : ''
    return { key: clean(item?.id || item?.key, 60) || String(index), name: clean(item?.name, 60), detail, buyGrams }
  }).filter(item => item.name).slice(0, 30)
})
const title = computed(() => clean(props.block.title, 60) || '需要补充的食材')
const summary = computed(() => clean(props.block.summary || props.block.description, 240))
</script>
<style scoped>
.shopping{margin:18rpx 0;padding:22rpx;border:1px solid #eadfca;border-radius:22rpx;background:#fffaf0}.shopping-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12rpx}.eyebrow{display:block;color:#958063;font-size:21rpx;letter-spacing:1rpx}.title{margin-top:3rpx;color:#624d35;font-size:31rpx;font-weight:700}.count{padding:5rpx 11rpx;border-radius:99rpx;background:#f3e7d0;color:#816746;font-size:20rpx}.item-list{margin-top:16rpx}.item{display:flex;align-items:center;gap:12rpx;padding:11rpx 0;border-top:1px solid #efe5d3}.checkbox{width:20rpx;height:20rpx;flex:none;border:2rpx solid #bea986;border-radius:6rpx}.item-name{flex:1;color:#5c4e3d;font-size:25rpx}.detail{display:block;margin-top:2rpx;color:#9a856b;font-size:20rpx}.amount{color:#937a59;font-size:22rpx}.summary{margin-top:13rpx;color:#786851;font-size:23rpx;line-height:1.55}.notice,.empty{margin-top:13rpx;color:#98856c;font-size:21rpx;line-height:1.5}.notice{padding-top:12rpx;border-top:1px solid #efe5d3}
</style>
