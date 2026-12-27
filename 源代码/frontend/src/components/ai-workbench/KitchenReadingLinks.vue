<template><view v-if="refs.length" class="xg-books"><text class="xg-books-label">厨艺读物 · {{ title || '相关方法' }}</text><button v-for="ref in refs" :key="ref.url" type="default" data-xg-kb="1" tabindex="0" role="button" class="xg-book" @click="visit(ref.url)">{{ ref.title }} ↗</button></view></template>
<script setup>
import { computed } from 'vue'
import data from '../../cookbook-knowledge.json'
const props=defineProps({items:{type:Array,default:()=>[]},title:{type:String,default:''}})
function approved(url){return typeof url==='string' && /^https:\/\//i.test(url) && safeLinks.has(url)}
const safeLinks=new Set()
function collect(obj){if(Array.isArray(obj)){obj.forEach(collect);return}if(!obj||typeof obj!=='object')return;for(const [k,v] of Object.entries(obj)){if((k==='url'||k==='href') && typeof v==='string')safeLinks.add(v);else if(typeof v==='object')collect(v)}}
collect(data)
const refs=computed(()=>props.items.filter(v=>v?.title && approved(v.url)).slice(0,2))
function visit(url){if(!approved(url))return
 // #ifdef H5
 window.open(url,'_blank','noopener,noreferrer')
 // #endif
 // #ifdef MP-WEIXIN
 uni.setClipboardData({data:url,success:()=>uni.showToast({title:'原文链接已复制',icon:'none'})})
 // #endif
}
</script>
<style scoped>.xg-books{margin:12rpx 0;padding:12rpx 16rpx;border-left:3px solid #9aac8e;background:#f4f6ef;border-radius:0 10rpx 10rpx}.xg-books-label{display:block;color:#66745d;font-size:22rpx}.xg-book{display:block;margin:4rpx 0 0;padding:6rpx 0;border:0;background:transparent;color:#30563f;font-size:23rpx;text-align:left;line-height:1.5;white-space:normal;word-break:break-word}.xg-book::after{border:0}</style>
