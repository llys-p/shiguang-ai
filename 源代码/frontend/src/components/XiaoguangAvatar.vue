<template>
  <view class="xg-face" :class="['xg-'+pose,{'xg-still':still,'xg-sheet':strip}]" :style="{width:size+'px',height:size+'px'}" aria-hidden="true">
    <image v-if="strip" :key="pose" class="xg-strip" :src="src" :style="{width:(size*3)+'px',height:size+'px'}" mode="scaleToFill" :draggable="false" />
    <image v-else class="xg-art" :src="src" mode="aspectFit" :draggable="false" />
    <view v-if="!still && !strip" class="xg-light" />
  </view>
</template>
<script setup>
import { computed } from 'vue'
const props=defineProps({pose:{type:String,default:'idle'},size:{type:Number,default:46},still:Boolean})
const strip=computed(()=>['walk','read','cook'].includes(props.pose))
const src=computed(()=>'/static/xiaoguang/'+(strip.value?'idle-'+props.pose:(['idle','wave','think','happy','care'].includes(props.pose)?props.pose:'idle'))+'.png')
</script>
<style scoped>
.xg-face{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;vertical-align:middle;pointer-events:none;line-height:1}
.xg-art{width:100%;height:100%;display:block;transform-origin:50% 86%;will-change:auto;user-select:none}
.xg-idle .xg-art{animation:xg-breathe 5.8s ease-in-out infinite}
.xg-wave .xg-art{animation:xg-wave .95s ease-in-out 2}
.xg-think .xg-art{animation:xg-think 2.8s ease-in-out infinite}
.xg-happy .xg-art{animation:xg-hop .82s cubic-bezier(.3,0,.3,1) 1}
.xg-care .xg-art{animation:xg-nod 1.4s ease-in-out 2}
.xg-light{position:absolute;left:46%;top:8%;width:11%;height:10%;border-radius:50%;background:#ffdf8e;opacity:0;box-shadow:0 0 4px 1px #ffedb3}
.xg-think .xg-light,.xg-idle .xg-light{animation:xg-light 5.8s ease-in-out infinite}
@keyframes xg-breathe{0%,70%,100%{transform:translateY(0) scale(1)}32%{transform:translateY(-2px) scale(1.018)}}
@keyframes xg-wave{0%,100%{transform:rotate(0)}25%{transform:rotate(-6deg)}65%{transform:rotate(4deg)}}
@keyframes xg-think{0%,100%{transform:rotate(-2deg)}50%{transform:translateY(-1px) rotate(3deg)}}
@keyframes xg-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-3px) rotate(-4deg)}75%{transform:translateY(0) scale(1.025,.98)}}
@keyframes xg-nod{0%,100%{transform:rotate(0)}50%{transform:rotate(-4deg) translateY(1px)}}
@keyframes xg-light{0%,66%,100%{opacity:0}76%{opacity:.75}85%{opacity:0}}
.xg-still .xg-art,.xg-still .xg-light{animation:none!important}
@media(prefers-reduced-motion:reduce){.xg-art,.xg-light{animation:none!important;transition:none!important}}
.xg-face.xg-sheet{position:relative;overflow:hidden;display:inline-block}
.xg-strip{position:absolute;top:0;left:0;max-width:none!important;display:block;transform:translateX(0);user-select:none;pointer-events:none}
.xg-walk .xg-strip{animation:xg-cels .68s steps(3,end) infinite}
.xg-read .xg-strip{animation:xg-cels 3.9s steps(3,end) infinite}
.xg-cook .xg-strip{animation:xg-cels 1.05s steps(3,end) infinite}
@keyframes xg-cels{from{transform:translateX(0)}to{transform:translateX(-100%)}}
.xg-still .xg-strip{animation:none!important}
@media(prefers-reduced-motion:reduce){.xg-strip{animation:none!important;transform:translateX(0)!important}}
</style>
