<template>
  <view v-if="videos.length > 1" class="video-choices">
    <view class="choice-heading">换个博主看做法</view>
    <view class="choices">
      <button v-for="item in videos" :key="item.url" class="choice"
        :class="{ current: item.url === selected }" :disabled="item.url === selected"
        @click="$emit('choose', item)">
        {{ item.author }} · {{ platformOf(item) }}
        <text v-if="videos.some(other => other.url !== item.url && other.author === item.author && platformOf(other) === platformOf(item))">{{ item.label || item.title }}</text>
      </button>
    </view>
  </view>
</template>
<script setup>
import { platformOf } from '../creator-lessons'
defineProps({ videos: Array, selected: String })
defineEmits(['choose'])
</script>
<style scoped>
.video-choices { padding:18rpx 14rpx }
.choice-heading { font-size:26rpx; font-weight:650; margin-bottom:12rpx }
.choices { display:flex; flex-wrap:wrap; gap:12rpx }
.choice { margin:0; padding:12rpx 20rpx; border-radius:22rpx; background:#fffcf6; border:1px solid #e8d7c2; font-size:24rpx; line-height:1.5; color:#674635 }
.choice.current[disabled] { color:#fff; background:#356647; border-color:#356647 }
</style>
