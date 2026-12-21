<template>
  <view class="recipes">
    <view class="section-label">{{ block.type === 'single_recipe' ? '这道菜的做法' : '为你挑了这些' }}</view>
    <scroll-view v-if="compact && !grid" class="recipe-scroll" scroll-x :show-scrollbar="false">
    <view class="recipe-list recipe-carousel">
      <view v-for="(recipe, index) in recipes" :key="recipe.id || index" class="recipe compact">
        <image v-if="recipePhoto(recipe.id, recipe.title) && !failedPhotos.has(recipe.id)" class="recipe-cover" :src="recipePhoto(recipe.id, recipe.title).src" mode="aspectFit" lazy-load @error="photoFailed(recipe.id)" />
        <view v-else class="dish-mark">{{ marks[index % marks.length] }}</view>
        <view class="recipe-title">{{ recipe.title || '未命名菜谱' }}</view>
        <view class="recipe-meta"><text>{{ recipe.minutes }} 分钟</text><text v-if="recipe.matchPercent != null">{{ recipe.matchPercent }}% 食材匹配</text></view>
        <view v-if="recipe.reason" class="recipe-reason" :class="{ collapsed: !expanded[recipe.id || index] }"><text class="reason-label">推荐理由</text>{{ recipe.reason }}</view>
        <button v-if="recipe.reason?.length > 30" class="reason-toggle" @click="toggleReason(recipe.id || index)">{{ expanded[recipe.id || index] ? '收起理由' : '展开理由' }}</button>
        <view class="recipe-actions"><button class="action" @click="viewRecipe(recipe)">查看做法</button><button class="action gentle" @click="emit('select', recipe)">选择这道</button></view>
        <button class="favorite" :disabled="favoriteBusy === recipe.id" @click="favorite(recipe)">{{ favorites.has(recipe.id) ? '♥ 已收藏' : '♡ 收藏' }}</button>
      </view>
    </view></scroll-view>
    <view v-else class="recipe-list" :class="{ 'recipe-grid': grid && compact }">
      <view v-for="(recipe, index) in recipes" :key="recipe.id || index" class="recipe" :class="{ compact }">
        <image v-if="recipePhoto(recipe.id, recipe.title) && !failedPhotos.has(recipe.id)" class="recipe-cover" :src="recipePhoto(recipe.id, recipe.title).src" mode="aspectFit" lazy-load @error="photoFailed(recipe.id)" />
        <view class="recipe-hero">
          <view v-if="!compact || !recipePhoto(recipe.id, recipe.title)" class="dish-mark">{{ marks[index % marks.length] }}</view>
          <view class="recipe-main"><view class="recipe-title">{{ recipe.title || '未命名菜谱' }}</view><view v-if="!compact" class="recipe-intro">{{ recipe.intro || '菜谱信息待补充' }}</view></view>
          <view v-if="recipe.matchPercent != null" class="match">{{ recipe.matchPercent }}%<text>匹配</text></view>
        </view>
        <view class="recipe-meta"><text v-if="recipe.minutes">约 {{ recipe.minutes }} 分钟</text><text v-if="!compact && recipe.ingredients?.length">{{ recipe.ingredients.length }} 种食材</text><text v-if="!compact && recipe.requiredTools?.length">{{ recipe.requiredTools.map(x => x.name).join('、') }}</text></view>
        <view v-if="recipe.nutrition?.complete" class="nutrition">每份约 {{ recipe.nutrition.perServing.kcal }} kcal · 蛋白质 {{ recipe.nutrition.perServing.protein }} g · 碳水 {{ recipe.nutrition.perServing.carbs }} g · 脂肪 {{ recipe.nutrition.perServing.fat }} g</view>
        <view v-if="recipe.reason" class="recipe-reason" :class="{ collapsed: compact && !expanded[recipe.id || index] }"><text class="reason-label">推荐理由</text>{{ recipe.reason }}</view>
        <button v-if="compact && recipe.reason?.length > 30" class="reason-toggle" @click="toggleReason(recipe.id || index)">{{ expanded[recipe.id || index] ? '收起理由' : '展开理由' }}</button>
        <view v-if="!compact && recipe.flavorOptions?.length" class="flavors">可调整口味：<text v-for="(option, i) in recipe.flavorOptions" :key="i">{{ option.flavor === 'SPICY' ? '加辣' : option.flavor === 'SOUR' ? '加酸' : option.flavor }}可用{{ option.ingredientName }}{{ option.gramsPerPerson }}g{{ i < recipe.flavorOptions.length - 1 ? '；' : '' }}</text></view>
        <view v-if="!compact && recipe.ingredients?.length" class="ingredients"><text v-for="(item, i) in recipe.ingredients.slice(0, 5)" :key="item.id || i" class="ingredient">{{ item.name }} {{ item.grams ? item.grams + 'g' : '' }}</text></view>
        <view v-if="recipe.missingIngredients?.length" class="missing">缺：{{ missingLabel(recipe.missingIngredients, compact ? 2 : 6) }}</view>
        <view class="recipe-actions"><button class="action" @click="viewRecipe(recipe)">查看做法</button><button class="action gentle" @click="emit('select', recipe)">选择这道</button></view>
        <button class="favorite" :disabled="favoriteBusy === recipe.id" @click="favorite(recipe)">{{ favorites.has(recipe.id) ? '♥ 已收藏' : '♡ 收藏' }}</button>
      </view>
    </view>
  </view>
</template>
<script setup>
import { computed, reactive, ref } from 'vue'
import { go, toast } from '../../kitchen'
import { recipePhoto } from '../../recipe-photos'
import { cachedFavorites, toggleFavorite } from '../../plaza'
const props = defineProps({ grid: Boolean, block: { type: Object, required: true } })
const emit = defineEmits(['select'])
const marks = ['🥬', '🍲', '🥗', '🍳']
const recipes = computed(() => Array.isArray(props.block.recipes) ? props.block.recipes.filter(x => x && typeof x === 'object').slice(0, 6) : [])
const compact = computed(() => props.block.type !== 'single_recipe' && recipes.value.length > 1)
const expanded = reactive({})
const failedPhotos = ref(new Set()), favorites = ref(new Set(cachedFavorites())), favoriteBusy = ref(null)
function photoFailed(id) { failedPhotos.value = new Set([...failedPhotos.value, id]) }
async function favorite(recipe) {
  favoriteBusy.value = recipe.id
  try { const saved = await toggleFavorite(recipe.id); const next = new Set(favorites.value); if (saved) next.add(recipe.id); else next.delete(recipe.id); favorites.value = next; toast(saved ? '已收藏' : '已取消收藏') }
  catch (error) { toast(error.message || '收藏未能保存') }
  finally { favoriteBusy.value = null }
}
function toggleReason(id) { expanded[id] = !expanded[id] }
function viewRecipe(recipe) { if (Number.isInteger(recipe.id) && recipe.id > 0) go('detail?id=' + recipe.id) }
function missingLabel(items, limit) { return items.slice(0, limit).map(item => item?.name + (Number.isFinite(Number(item?.grams)) && Number(item.grams) > 0 ? ' ' + Number(item.grams) + 'g' : '')).filter(Boolean).join('、') + (items.length > limit ? '等' : '') }
</script>
<style scoped>
.recipes { margin: 18rpx 0; min-width: 0 }
.section-label { color: #785d4e; font-size: 27rpx; font-weight: 700; margin: 0 0 10rpx 4rpx }
.recipe-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12rpx }
.recipe-scroll{width:100%;white-space:nowrap}.recipe-carousel{display:flex;gap:14rpx;width:max-content;padding-right:54rpx}.recipe-carousel .recipe{width:295rpx;white-space:normal;flex:none}.favorite{margin:8rpx 0 0;padding:5rpx 0;background:transparent;color:#b56558;font-size:21rpx;text-align:left}
.recipe { box-sizing: border-box; min-width: 0; padding: 20rpx; margin-top: 13rpx; border-radius: 22rpx; background: #fffcf6; border: 1px solid #e1e2d5; box-shadow: 0 8rpx 22rpx rgba(65, 85, 61, .06) }
.recipe-grid .recipe { display: flex; flex-direction: column; margin: 0; padding: 11rpx; border-radius: 16rpx }
.recipe-cover { display: block; width: 100%; height: 260rpx; margin-bottom: 14rpx; border-radius: 14rpx }
.compact .recipe-cover { margin-bottom: 9rpx; border-radius: 10rpx }
.recipe-hero { display: flex; align-items: center; gap: 16rpx }
.dish-mark { display: grid; place-items: center; height: 76rpx; width: 76rpx; flex: none; border-radius: 20rpx; background: #fbf2e8; font-size: 41rpx }
.compact .dish-mark { width: 42rpx; height: 42rpx; border-radius: 11rpx; font-size: 26rpx }
.recipe-main { min-width: 0; flex: 1 }
.recipe-title { color: #4b3a32; font-size: 31rpx; font-weight: 700; overflow-wrap: anywhere }
.compact .recipe-title { font-size: 25rpx; line-height: 1.3 }
.recipe-intro { overflow: hidden; color: #785d4e; font-size: 23rpx; white-space: nowrap; text-overflow: ellipsis; margin-top: 5rpx }
.match { min-width: 65rpx; color: #785d4e; font-size: 29rpx; font-weight: 700; text-align: right }
.match text { display: block; font-size: 19rpx; font-weight: 400 }
.compact .match { min-width: 43rpx; font-size: 23rpx }
.compact .match text { font-size: 17rpx }
.recipe-meta { display: flex; flex-wrap: wrap; gap: 12rpx; margin-top: 15rpx; color: #785d4e; font-size: 23rpx }
.recipe-meta text:not(:last-child)::after { content: '·'; margin-left: 12rpx; color: #dcc7b3 }
.compact .recipe-meta { margin-top: 6rpx; font-size: 20rpx }
.recipe-reason { margin-top: 12rpx; color: #785d4e; font-size: 23rpx; line-height: 1.5; overflow-wrap: anywhere }
.reason-label { display: block; color: #aa5835; font-weight: 700 }
.compact .recipe-reason { font-size: 20rpx; line-height: 1.45; margin-top: 8rpx }
.compact .recipe-reason.collapsed { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden }
.reason-toggle { align-self: flex-start; margin: 2rpx 0 0; padding: 0; border: 0; background: transparent; color: #aa5835; font-size: 19rpx; line-height: 1.4 }
.flavors { margin-top: 8rpx; color: #8a6947; font-size: 22rpx; line-height: 1.5 }
.ingredients { display: flex; flex-wrap: wrap; gap: 8rpx; margin-top: 13rpx }
.ingredient { padding: 6rpx 10rpx; border-radius: 8rpx; background: #f3f4ed; color: #785d4e; font-size: 21rpx }
.missing { margin-top: 12rpx; padding: 9rpx 12rpx; border-radius: 10rpx; background: #fff1e7; color: #9c6040; font-size: 22rpx }
.compact .missing { font-size: 19rpx; padding: 5rpx 7rpx; margin-top: 7rpx }
.recipe-actions { display: flex; gap: 10rpx; margin-top: 16rpx }
.nutrition { margin-top: 8rpx; color: #805e48; font-size: 20rpx; line-height: 1.5 }
.nutrition.muted { color: #9b7666 }
.compact .recipe-actions { gap: 5rpx; margin-top: auto; padding-top: 10rpx }
.action { flex: 1; padding: 13rpx; margin: 0; border-radius: 12rpx; background: #aa5835; color: #fff; font-size: 24rpx }
.action.gentle { background: #f2e5d5; color: #aa5835 }
.compact .action { min-width: 0; padding: 8rpx 1rpx; border-radius: 8rpx; font-size: 19rpx; line-height: 1.3; white-space: nowrap }
.recipe-grid { padding-bottom: calc(50rpx + env(safe-area-inset-bottom)) }
.recipe-grid .recipe-cover { height: 300rpx }
.recipe-grid .recipe-hero { gap: 6rpx }
.recipe-grid .recipe-title { font-size: 27rpx }
.recipe-grid .action { padding: 16rpx 0; font-size: 22rpx }
.recipe-grid .favorite { font-size: 23rpx; text-align: center }
</style>
