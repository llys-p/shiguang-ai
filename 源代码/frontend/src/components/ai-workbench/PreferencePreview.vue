<template>
  <view class="preferences"><view class="head"><view><text class="eyebrow">饮食偏好草案</text><view class="title">{{ title }}</view></view><text class="pending">待确认</text></view>
    <view v-if="rows.length" class="rows"><view v-for="(row, index) in rows" :key="row.key || index" class="row"><text class="name">{{ row.name }}</text><view class="states"><text :class="{ muted: !row.current }">{{ stateLabel(row.current) }}</text><text class="arrow">→</text><text class="next">{{ stateLabel(row.next) }}</text></view></view></view>
    <view v-else class="empty">暂未收到可核对的偏好变更明细。</view><view v-if="summary" class="summary">{{ summary }}</view><view class="notice">这是偏好预览；确认前不会修改当前角色的偏好设置。</view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const clean = (value, max = 80) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const allowed = new Set(['like', 'dislike', 'avoid', 'none', 'neutral'])
const normalize = value => { const key = clean(value, 16).toLowerCase(); return allowed.has(key) ? key : 'none' }
const data = computed(() => props.block.data && typeof props.block.data === 'object' ? props.block.data : props.block)
const rows = computed(() => {
  const source = Array.isArray(data.value.changes) ? data.value.changes : Array.isArray(data.value.items) ? data.value.items : [data.value]
  return source.map((item, index) => {
    const current = item?.currentlyDisliked === true ? 'dislike' : normalize(item?.current ?? item?.currentKind)
    const next = item?.disliked === true ? 'dislike' : normalize(item?.next ?? item?.kind ?? item?.newKind)
    return { key: clean(item?.ingredientId ?? item?.id, 60) || String(index), name: clean(item?.name || item?.ingredientName, 60), current, next }
  }).filter(row => row.name).slice(0, 30)
})
const title = computed(() => clean(data.value.title, 60) || '偏好调整')
const summary = computed(() => clean(data.value.summary || data.value.description, 240))
function stateLabel(value) { return ({ like: '喜欢', dislike: '不喜欢', avoid: '忌口', neutral: '无偏好', none: '无偏好' })[value] || '无偏好' }
</script>
<style scoped>
.preferences{margin:18rpx 0;padding:22rpx;border:1px solid #e4d9e6;border-radius:22rpx;background:#fbf6fa}.head{display:flex;justify-content:space-between;gap:12rpx;align-items:flex-start}.eyebrow{display:block;color:#967e97;font-size:21rpx;letter-spacing:1rpx}.title{margin-top:3rpx;color:#604862;font-size:31rpx;font-weight:700}.pending{padding:5rpx 11rpx;border-radius:99rpx;background:#eee2ef;color:#846486;font-size:20rpx}.rows{margin-top:16rpx}.row{display:flex;align-items:center;justify-content:space-between;gap:12rpx;padding:12rpx 0;border-top:1px solid #eadfeb}.name{color:#654f66;font-size:25rpx}.states{display:flex;align-items:center;gap:8rpx;color:#856f86;font-size:22rpx;white-space:nowrap}.arrow{color:#ac9cac}.next{color:#735277;font-weight:700}.muted{color:#a99baa}.summary{margin-top:13rpx;color:#7d687f;font-size:23rpx;line-height:1.55}.notice,.empty{margin-top:13rpx;color:#98879a;font-size:21rpx;line-height:1.5}.notice{padding-top:12rpx;border-top:1px solid #eadfeb}
</style>
