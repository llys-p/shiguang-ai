<template>
  <view class="nav-space">
    <view class="primary-nav">
      <button v-for="item in items" :key="item.page" class="nav-item"
        :class="{ selected: item.page === active }" :aria-label="item.text"
        @tap="item.page !== active && go(item.page)">
        <image :src="'/static/tab-icons/' + item.icon + (item.page === active ? '-selected.png' : '-normal.png')" />
        <text>{{ item.text }}</text>
      </button>
    </view>
  </view>
</template>
<script setup>
import { go } from '../kitchen'
defineProps({ active: { type: String, required: true } })
const items = [
  { page: 'home', text: '今日', icon: 'today' },
  { page: 'plan', text: '计划', icon: 'plan' },
  { page: 'plaza', text: '美食广场', icon: 'recipe' },
  { page: 'pantry', text: '冰箱', icon: 'fridge' },
  { page: 'personal', text: '我的', icon: 'personal' },
]
</script>
<style scoped>
.nav-space { height: calc(100rpx + env(safe-area-inset-bottom)) }
.primary-nav { position: fixed; left: 0; right: 0; bottom: 0; display: flex; z-index: 5; background: #fffcf6; border-top: 1px solid #e5dfd2; padding-bottom: env(safe-area-inset-bottom) }
.nav-item { flex: 1; min-width: 0; height: 100rpx; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4rpx; padding: 0; margin: 0; border: 0; background: transparent; color: #7d6b5c; line-height: 1.3; font-size: 20rpx }
.nav-item image { width: 44rpx; height: 44rpx; transition: transform 180ms ease }
.selected { color: #aa5835; font-weight: 650 }
.selected image { transform: translateY(-3rpx) scale(1.06) }
</style>
