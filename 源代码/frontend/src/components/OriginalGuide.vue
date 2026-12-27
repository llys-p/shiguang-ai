<template>
  <view v-if="guide" class="reference">
    <view class="guide-name">原片回看 · {{ guide.points.length }} 个重点</view>
    <view class="origin">按原片画面整理 · 图标为步骤示意</view>
    <view v-for="point in guide.points" :key="point.start" class="moment" :class="{ current: point.start === active }">
      <view class="moment-top">
        <image :src="stepArt(point.label)" mode="aspectFit" class="moment-icon" />
        <text class="phase">{{ point.label }}</text>
        <!-- #ifdef H5 -->
        <button class="small replay-point" @click="emit('seek',point.start)">▶ {{ clock(point.start) }}</button>
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <text>{{ clock(point.start) }}</text>
        <!-- #endif -->
      </view>
      <view>{{ point.cue }}</view>
      <view v-if="point.quote" class="caption">原片字幕「{{ point.quote }}」</view>
      <view class="point-tip">食光提醒 · {{ point.tip }}</view>
    </view>
    <view class="origin">{{ guide.excerpt ? '据博主公开简介整理' : '食光整理 · 同菜参考做法' }} · 步骤示意</view>
    <view class="guide-name">{{ guide.title }}</view>
    <view v-if="guide.excerpt" class="source-text">简介摘录「{{ guide.excerpt }}」</view>
    <view v-for="(step, i) in guide.steps" :key="i" class="guide-line">
      <image :src="stepArt(step[0])" class="diagram" mode="aspectFit" />
      <view>
        <view class="phase">{{ i + 1 }} · {{ step[0] }}</view>
        <view class="how">{{ step[1] }}</view>
      </view>
    </view>
    <view class="attention"><text>食光提醒　</text>{{ guide.tip }}</view>
  </view>
</template>
<script setup>
import { stepArt } from '../step-art'
defineProps({ guide: Object, active: Number })
const emit = defineEmits(['seek'])
const clock = seconds => [Math.floor(seconds/60), seconds%60].map(n => String(n).padStart(2,'0')).join(':')
</script>
<style scoped>
.reference { margin:20rpx 0; padding:24rpx; border-radius:28rpx; background:#fffefa; color:#403c30; line-height:1.55; font-size:27rpx }
.origin { color:#57705c; font-size:23rpx }
.guide-name { color:#24543e; font-size:34rpx; margin:8rpx 0; font-weight:700 }
.source-text { color:#8d4d2a; margin:12rpx 0 }
.guide-line { display:flex; align-items:flex-start; gap:16rpx; border-top:1px solid #ede8da; padding:20rpx 0 }
.diagram { width:78rpx; height:78rpx; flex:none }
.phase { font-size:29rpx; color:#275740; font-weight:650; margin-bottom:5rpx }
.attention { padding:20rpx; background:#fbefd9; border-radius:18rpx; color:#704627 }
.attention text { font-weight:700 }
.moment { background:#f6f7ee; border-radius:24rpx; margin:18rpx 0; padding:20rpx }
.moment.current { box-shadow:inset 0 0 0 2px #87a981 }
.moment-top { display:flex; gap:12rpx; align-items:center; margin-bottom:12rpx }
.moment-icon { width:58rpx; height:58rpx; flex:none }
.moment-top .replay-point { margin:0 0 0 auto; color:white; background:#28583f; font-size:25rpx; padding:10rpx 18rpx; white-space:nowrap }
.caption { color:#904b2b; margin-top:10rpx; font-weight:600; white-space:pre-line }
.point-tip { border-top:1px solid #dce6d3; color:#386147; font-size:25rpx; margin-top:12rpx; padding-top:10rpx }
</style>
