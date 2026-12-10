<template>
  <view class="block profile-card">
    <button class="profile-head" @click="open = !open"><view><text class="eyebrow">此刻的身体与摄入</text><view class="block-title">健康状态快照</view></view><text class="fold">{{ open ? '收起 ︿' : '查看 ﹀' }}</text></button>
    <view v-if="open" class="profile-body">
      <view v-if="basics.length" class="facts"><view v-for="item in basics" :key="item.label" class="fact"><text class="fact-value">{{ item.value }}</text><text class="fact-label">{{ item.label }}</text></view></view>
      <view v-if="nutrients.length" class="nutrients"><view v-for="item in nutrients" :key="item.label" class="nutrient"><view class="nutrient-top"><text>{{ item.label }}</text><text>{{ item.value }}</text></view><view class="bar"><view class="bar-fill" :style="{ width: item.percent + '%' }" /></view></view></view>
      <view v-if="!basics.length && !nutrients.length" class="empty">暂未填写身体资料或记录营养摄入；食光不会补造这些数据。</view>
      <view class="source">数据来自当前角色的个人档案与今日饮食记录。</view>
    </view>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const open = ref(false)
const data = computed(() => props.block.data && typeof props.block.data === 'object' ? props.block.data : {})
const profile = computed(() => data.value.profile && typeof data.value.profile === 'object' ? data.value.profile : data.value)
const nutrition = computed(() => data.value.nutrition && typeof data.value.nutrition === 'object' ? data.value.nutrition : data.value)
const basics = computed(() => [
  profile.value.heightCm && { label: '身高', value: profile.value.heightCm + ' cm' }, profile.value.weightKg && { label: '体重', value: profile.value.weightKg + ' kg' }, profile.value.age && { label: '年龄', value: profile.value.age + ' 岁' }, profile.value.activityLevel && { label: '活动量', value: profile.value.activityLevel }, profile.value.dietGoal && { label: '目标', value: profile.value.dietGoal },
].filter(Boolean))
const nutrients = computed(() => [{ label: '今日能量', value: nutrition.value.todayKcal, unit: ' kcal', cap: 2000 }, { label: '蛋白质', value: nutrition.value.proteinGrams, unit: ' g', cap: 80 }, { label: '碳水', value: nutrition.value.carbsGrams, unit: ' g', cap: 250 }, { label: '脂肪', value: nutrition.value.fatGrams, unit: ' g', cap: 60 }].filter(x => Number.isFinite(Number(x.value))).map(x => ({ ...x, value: Number(x.value) + x.unit, percent: Math.min(100, Math.round(Number(x.value) / x.cap * 100)) })))
</script>
<style scoped>
.block { margin: 16rpx 0; border-radius: 22rpx; overflow: hidden; background: #fffcf6; border: 1px solid #e4e1d4 }.profile-head { display: flex; width: 100%; padding: 22rpx 24rpx; margin: 0; background: transparent; color: #4b3a32; text-align: left; align-items: center; justify-content: space-between; font: inherit }.eyebrow { font-size: 21rpx; letter-spacing: 1rpx; color: #8c6c58 }.block-title { margin-top: 3rpx; font-size: 30rpx; font-weight: 700 }.fold { font-size: 24rpx; color: #785d4e }.profile-body { padding: 0 24rpx 22rpx }.facts { display: flex; flex-wrap: wrap; gap: 12rpx }.fact { min-width: 26%; flex: 1; padding: 15rpx; border-radius: 14rpx; background: #f5f4eb }.fact-value,.fact-label { display: block }.fact-value { font-size: 26rpx; color: #4b3a32; font-weight: 650 }.fact-label,.source,.empty { font-size: 21rpx; color: #785d4e; margin-top: 5rpx }.nutrients { margin-top: 16rpx }.nutrient { margin-top: 11rpx }.nutrient-top { display: flex; justify-content: space-between; font-size: 24rpx; color: #785d4e }.bar { height: 10rpx; overflow: hidden; margin-top: 7rpx; border-radius: 99rpx; background: #f2e5d5 }.bar-fill { height: 100%; border-radius: inherit; background: #8c6c58; transition: width .4s ease }.source { margin-top: 16rpx }.empty { line-height: 1.6 }
</style>
