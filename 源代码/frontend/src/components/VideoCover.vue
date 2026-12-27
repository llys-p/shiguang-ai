<template>
  <view class="video-cover">
    <view class="cover-hit" role="button" tabindex="0" @keydown.enter.prevent="$emit('play')" @keydown.space.prevent="$emit('play')" aria-label="播放视频教程" @click="$emit('play')">
      <slot />
      <view class="play-tag"><view class="triangle" />播放视频教程</view>
    </view>
    <button v-if="zoom" class="zoom" @click="$emit('zoom')">看大图</button>
  </view>
</template>
<script setup>
defineProps({ zoom: Boolean })
defineEmits(['play', 'zoom'])
</script>
<style scoped>
.video-cover { position:relative; overflow:hidden; border-radius:22rpx; background:#eedfc8 }
.video-cover button { margin:0; padding:0; border:0; line-height:1.3; color:white }
.video-cover button::after { border:0 }
.cover-hit { touch-action:manipulation; display:block; position:relative; color:white; cursor:pointer; width:100%; background:transparent; font-size:0 }
.play-tag,.zoom { position:absolute; background:rgba(31,37,27,.78); border-radius:99rpx; white-space:nowrap }
.play-tag { left:50%; top:50%; transform:translate(-50%,-50%); display:flex; align-items:center; gap:15rpx; padding:17rpx 28rpx; font-size:28rpx; font-weight:600;  border:1px solid rgba(255,255,255,.45) }
.triangle { width:0; height:0; border:13rpx solid transparent; border-left:21rpx solid #fff; border-right:0 }
.video-cover .zoom { right:14rpx; top:14rpx; font-size:23rpx; padding:13rpx 21rpx }
.cover-hit .play-tag, .cover-hit :deep(.hero), .cover-hit :deep(.cover), .cover-hit :deep(.recipe-photo) { pointer-events:none }
.cover-hit:active .play-tag { background:#305b41 }
</style>
