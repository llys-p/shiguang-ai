<template>
  <view class="plan-preview">
    <view class="plan-head"><view><text class="eyebrow">饮食计划草案</text><view class="title">{{ title }}</view></view><text class="draft-pill">待确认</text></view>
    <view v-if="days.length" class="day-list"><scroll-view v-if="days.length > 1" class="date-scroll" scroll-x><view class="date-chips"><button v-for="day in days" :key="day.date" class="date-chip" :class="{ active: selectedDate === day.date }" @click="selectedDate = day.date">{{ dateLabel(day.date) }}</button></view></scroll-view><view v-for="day in visibleDays" :key="day.date" class="day"><view class="day-date">{{ dateLabel(day.date) }}</view><view v-for="(meal, index) in day.meals" :key="meal.key || index" class="meal"><text class="meal-name">{{ mealLabel(meal.meal) }}</text><view class="meal-copy"><text class="meal-title">{{ meal.title }}<text v-if="meal.servings"> · {{ meal.servings }} 人份</text></text><text v-if="meal.note" class="meal-note">{{ meal.note }}</text></view></view></view></view>
    <view v-else-if="change" class="change"><view class="day-date">{{ dateLabel(change.date) }} · {{ mealLabel(change.meal) }}</view><view class="before-after"><text>{{ change.before }}</text><text class="arrow">→</text><text class="after">{{ change.after || '待安排' }}</text></view></view>
    <view v-else class="empty">这份计划尚未包含可展示的日期或餐次。</view>
    <view v-if="summary" class="summary">{{ summary }}</view>
  </view>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
const props = defineProps({ block: { type: Object, required: true } })
const mealLabels = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' }
const text = (value, max = 80) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
function normalizeMeal(value, index) {
  if (!value || typeof value !== 'object') return null
  const title = text(value.title || value.recipeTitle || value.recipe?.title || value.detail?.dish?.title)
  if (!title) return null
  const meal = text(value.meal, 16).toLowerCase()
  return { key: text(value.id || value.key, 60) || String(index), meal, title, servings: Number.isInteger(value.servings) ? value.servings : null, note: text(value.note || value.reason, 120) }
}
const days = computed(() => {
  const source = Array.isArray(props.block.days) ? props.block.days : Array.isArray(props.block.plan) ? props.block.plan : []
  const grouped = source.map((day, index) => ({ date: validDate(day?.date) ? day.date : '', meals: (Array.isArray(day?.meals) ? day.meals : Array.isArray(day?.entries) ? day.entries : []).map(normalizeMeal).filter(Boolean) })).filter(day => day.date && day.meals.length)
  if (grouped.length) return grouped.slice(0, 7)
  const entries = Array.isArray(props.block.entries) ? props.block.entries : []
  const byDate = new Map()
  entries.forEach((entry, index) => { if (!validDate(entry?.date)) return; const meal = normalizeMeal(entry, index); if (!meal) return; if (!byDate.has(entry.date)) byDate.set(entry.date, []); byDate.get(entry.date).push(meal) })
  return [...byDate.entries()].slice(0, 7).map(([date, meals]) => ({ date, meals }))
})
const selectedDate = ref('')
watch(days, list => { if (!list.some(day => day.date === selectedDate.value)) selectedDate.value = list[0]?.date || '' }, { immediate: true })
const visibleDays = computed(() => days.value.filter(day => day.date === selectedDate.value))
const title = computed(() => text(props.block.title, 60) || '本次安排')
const summary = computed(() => text(props.block.summary || props.block.description, 240))
const change = computed(() => {
  const value = props.block.change
  return value && validDate(value.date) && text(value.before) ? { date: value.date, meal: text(value.meal, 16), before: text(value.before, 80), after: text(value.after, 80) } : null
})
function mealLabel(value) { return mealLabels[value] || (value ? value.slice(0, 8) : '餐次') }
function dateLabel(value) { return value.slice(5).replace('-', ' 月 ') + ' 日' }
</script>
<style scoped>
.plan-preview{margin:18rpx 0;padding:22rpx;border:1px solid #f2e5d5;border-radius:22rpx;background:#fbf2e8}.plan-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12rpx}.eyebrow{display:block;color:#8c6c58;font-size:21rpx;letter-spacing:1rpx}.title{margin-top:3rpx;color:#4b3a32;font-size:31rpx;font-weight:700}.draft-pill{padding:5rpx 11rpx;border-radius:99rpx;background:#f2e5d5;color:#785d4e;font-size:20rpx}.day-list{margin-top:16rpx}.day{padding:14rpx 0;border-top:1px solid #f2e5d5}.day-date{margin-bottom:8rpx;color:#785d4e;font-size:24rpx;font-weight:700}.meal{display:flex;gap:13rpx;padding:8rpx 0}.meal-name{width:58rpx;flex:none;color:#8c6c58;font-size:22rpx}.meal-copy{min-width:0}.meal-title{display:block;color:#4b3a32;font-size:25rpx;line-height:1.4}.meal-note{display:block;margin-top:2rpx;color:#8c6c58;font-size:21rpx;line-height:1.45}.summary{margin-top:13rpx;color:#785d4e;font-size:23rpx;line-height:1.55}.notice,.empty{margin-top:13rpx;color:#8c6c58;font-size:21rpx;line-height:1.5}.notice{padding-top:12rpx;border-top:1px solid #f2e5d5}
.change{margin-top:16rpx;padding:14rpx;border-top:1px solid #f2e5d5}.before-after{display:flex;align-items:center;gap:10rpx;color:#785d4e;font-size:24rpx}.before-after .arrow{color:#8c6c58}.before-after .after{color:#4b3a32;font-weight:700}
.date-scroll{width:100%;white-space:nowrap;margin:14rpx 0}.date-chips{display:flex;width:max-content;gap:8rpx}.date-chip{flex:none;margin:0;padding:9rpx 13rpx;background:#fff9f0;border-radius:12rpx;color:#745f4e;font-size:21rpx}.date-chip.active{background:#dfe9dc;color:#3a6947;font-weight:700}
</style>
