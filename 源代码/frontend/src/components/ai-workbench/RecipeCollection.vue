<template>
  <view class="collection">
    <view class="collection-title">{{ isCombo ? '这一餐搭配' : '菜谱对比' }}</view>
    <view v-if="isCombo" class="summary">{{ recipes.map(item => item.title).join(' ＋ ') }}</view>
    <view v-if="isCombo && nutrition" class="nutrition">整餐每人约 {{ nutrition.kcal }} kcal · 蛋白质 {{ nutrition.protein }} g · 碳水 {{ nutrition.carbs }} g · 脂肪 {{ nutrition.fat }} g</view>
    <view v-if="isCombo && ingredients.length" class="ingredients">食材：{{ ingredients.join('、') }}</view>
    <scroll-view class="cards-scroll" scroll-x><view class="cards">
      <view v-for="recipe in recipes" :key="recipe.id" class="dish">
        <image v-if="recipePhoto(recipe.id, recipe.title) && !failedPhotos.has(recipe.id)" :src="recipePhoto(recipe.id, recipe.title).src" mode="aspectFit" lazy-load @error="photoFailed(recipe.id)" />
        <view v-else class="photo-fallback">{{ recipe.title.slice(0, 2) }}</view>
        <view class="dish-body"><view class="dish-title">{{ recipe.title }}</view><view class="meta">{{ recipe.minutes }} 分钟 · 食材匹配 {{ recipe.matchPercent }}%</view>
          <view v-if="!isCombo && recipe.nutrition?.complete" class="meta">每份约 {{ recipe.nutrition.perServing.kcal }} kcal · 蛋白质 {{ recipe.nutrition.perServing.protein }} g</view>
          <view v-if="recipe.reason" class="reason">{{ recipe.reason }}</view>
          <view class="actions"><button @click="go('detail?id=' + recipe.id)">查看做法</button><button @click="emit('select', recipe)">单独选这道</button></view>
        </view>
      </view>
    </view></scroll-view>
    <button v-if="isCombo && recipes.length > 1" class="whole-meal" @click="emit('select-all', recipes)">整餐加入计划</button>
    <view v-if="!isCombo" class="meta">暂无可信价格时不比较价格；营养仅显示已有完整成分数据的菜谱。</view>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { go } from '../../kitchen'
import { recipePhoto } from '../../recipe-photos'
const props = defineProps({ block: { type: Object, required: true } })
const emit = defineEmits(['select', 'select-all'])
const isCombo = computed(() => props.block.type === 'meal_combo')
const recipes = computed(() => Array.isArray(props.block.recipes) ? props.block.recipes.filter(item => Number.isInteger(item?.id)).slice(0, 6) : [])
const failedPhotos = ref(new Set())
function photoFailed(id) { failedPhotos.value = new Set([...failedPhotos.value, id]) }
const nutrition = computed(() => {
  if (!recipes.value.length || recipes.value.some(item => !item.nutrition?.complete || !item.nutrition?.perServing)) return null
  const keys = ['kcal', 'protein', 'carbs', 'fat']
  return Object.fromEntries(keys.map(key => [key, Math.round(recipes.value.reduce((sum, item) => sum + Number(item.nutrition.perServing[key] || 0), 0) * 10) / 10]))
})
const ingredients = computed(() => [...new Set(recipes.value.flatMap(item => (item.ingredients || []).map(line => line.name).filter(Boolean)))].slice(0, 12))
</script>
<style scoped>
.collection{margin:14rpx 0;padding:17rpx;border-radius:18rpx;background:#f7f9f2;border:1px solid #dee9d9}.collection-title{font-size:28rpx;font-weight:700;color:#3c6645}.summary,.ingredients,.nutrition{margin:8rpx 0;color:#5d705c;font-size:22rpx;line-height:1.45}.cards-scroll{width:100%;white-space:nowrap}.cards{display:flex;width:max-content;gap:12rpx}.dish{flex:none;width:285rpx;white-space:normal;overflow:hidden;border-radius:14rpx;background:white;border:1px solid #e2e9dd}.dish image,.photo-fallback{display:block;width:100%;height:205rpx;background:#f1f3ea}.photo-fallback{display:flex;align-items:center;justify-content:center;color:#749477;font-size:36rpx}.dish-body{padding:12rpx}.dish-title{font-size:25rpx;font-weight:700;color:#445c45}.meta,.reason{color:#6a7568;font-size:20rpx;line-height:1.45}.reason{margin:8rpx 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.actions{display:flex;gap:5rpx;margin-top:9rpx}.actions button{flex:1;min-width:0;margin:0;padding:7rpx 2rpx;border-radius:8rpx;background:#eaf1e5;color:#456b4d;font-size:19rpx}.whole-meal{margin:12rpx 0 0;padding:12rpx;border-radius:12rpx;background:#5e8967;color:white;font-size:24rpx}
</style>
