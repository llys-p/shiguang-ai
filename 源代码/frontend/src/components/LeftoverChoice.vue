<template>
  <view v-if="options.length" class="saved-meal">
    <view class="title">下一餐 · 有留餐可搭配</view>
    <view v-for="row in options.slice(0,3)" :key="row.key" class="row option">
      <view>
        <view>{{ row.title }} · 余 {{ row.amount }} 人份</view>
        <view class="meta">{{ row.date }} 留下 · 本餐用 {{ Math.min(1,row.amount) }} 份</view>
        <button v-if="pair" class="pair" @click="ask(row)">✦ 问 AI 配什么菜 ›</button>
      </view>
      <button class="small" @click="reserve(row)">加入{{ row.label }}</button>
    </view>
    <view class="meta">先核对保存情况，拿不准就跳过。</view>
  </view>
</template>
<script setup>
import { ref, watch, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { leftoverOptions } from '../meal-advice'
import { reserveLeftover } from '../meal-plan'
import { currentRole } from '../roles'
import { go, toast } from '../kitchen'
const props = defineProps({date:String,meal:String,pair:Boolean})
const options=ref([])
function refresh() {
  try { options.value=leftoverOptions(props.date,props.meal) }
  catch { options.value=[] }
}
onMounted(refresh)
onShow(refresh)
watch(()=>[props.date,props.meal],refresh)
function ask(row) {
  uni.setStorageSync('sg.aiHandoff',row.label+'我有留餐「'+row.title+'」'+Math.min(1,row.amount)+'人份，结合我的口味和冰箱推荐一道不同的配菜。')
  go('ai-workbench')
}
function reserve(row) {
  const owner=currentRole().id
  uni.showModal({title:'确认保存妥当，可以留到这餐？',content:row.label+'安排'+row.title+' '+Math.min(1,row.amount)+' 人份。不会再次采购、扣库存或记为已吃。',confirmText:'确认安排',success:({confirm})=>{
    if (!confirm || currentRole().id!==owner) return
    refresh()
    const fresh=options.value.find(r=>r.key===row.key && r.target===row.target && r.slot===row.slot && r.amount===row.amount)
    if (!fresh) return toast('留餐或计划已变动，请重新核对')
    try {
      reserveLeftover(fresh,row.target,row.slot)
      refresh()
      go('plan?date='+row.target)
    } catch(e) { toast(e.message) }
  }})
}
</script>
<style scoped>
.saved-meal { background:#f1f5e7; color:#335238; border:1px solid #d6e5c9; border-radius:24rpx; padding:22rpx; margin:16rpx 0; font-size:28rpx; overflow-wrap:anywhere }
.option { margin:16rpx 0; gap:16rpx }
.pair { background:transparent; padding:0; text-align:left; font-size:25rpx; color:#356446 }
.option .small { margin:0; flex-shrink:0; background:#356446;color:white }
</style>
