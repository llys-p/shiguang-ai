<template>
  <view class="recipes"><view class="section-label">{{ block.type === 'single_recipe' ? '这道菜的做法' : '为你挑了这些' }}</view><view v-for="(recipe, index) in recipes" :key="recipe.id || index" class="recipe">
    <image v-if="recipePhoto(recipe.id, recipe.title)" class="recipe-cover" :src="recipePhoto(recipe.id, recipe.title).src" mode="aspectFill" lazy-load />
    <view class="recipe-hero"><view class="dish-mark">{{ marks[index % marks.length] }}</view><view class="recipe-main"><view class="recipe-title">{{ recipe.title || '未命名菜谱' }}</view><view class="recipe-intro">{{ recipe.intro || '菜谱信息待补充' }}</view></view><view v-if="recipe.matchPercent != null" class="match">{{ recipe.matchPercent }}%<text>匹配</text></view></view>
    <view class="recipe-meta"><text v-if="recipe.minutes">约 {{ recipe.minutes }} 分钟</text><text v-if="recipe.ingredients?.length">{{ recipe.ingredients.length }} 种食材</text><text v-if="recipe.requiredTools?.length">{{ recipe.requiredTools.map(x => x.name).join('、') }}</text></view>
    <view v-if="recipe.reason" class="recipe-reason">推荐理由：{{ recipe.reason }}</view>
    <view v-if="recipe.flavorOptions?.length" class="flavors">可调整口味：<text v-for="(option, i) in recipe.flavorOptions" :key="i">{{ option.flavor === 'SPICY' ? '加辣' : option.flavor === 'SOUR' ? '加酸' : option.flavor }}可用{{ option.ingredientName }}{{ option.gramsPerPerson }}g{{ i < recipe.flavorOptions.length - 1 ? '；' : '' }}</text></view>
    <view v-if="recipe.ingredients?.length" class="ingredients"><text v-for="(item, i) in recipe.ingredients.slice(0, 5)" :key="item.id || i" class="ingredient">{{ item.name }} {{ item.grams ? item.grams + 'g' : '' }}</text></view>
    <view v-if="recipe.missingIngredients?.length" class="missing">还需购买：{{ missingLabel(recipe.missingIngredients) }}</view>
    <view class="recipe-actions"><button class="action" @click="viewRecipe(recipe)">查看做法</button><button class="action gentle" @click="emit('select', recipe)">选择这道</button></view>
  </view></view>
</template>
<script setup>
import { computed } from 'vue'
import { go } from '../../kitchen'
import { recipePhoto } from '../../recipe-photos'
const props = defineProps({ block: { type: Object, required: true } })
const emit = defineEmits(['select'])
const marks = ['🥬', '🍲', '🥗', '🍳']
const recipes = computed(() => Array.isArray(props.block.recipes) ? props.block.recipes.filter(x => x && typeof x === 'object').slice(0, 6) : [])
function viewRecipe(recipe) { if (Number.isInteger(recipe.id) && recipe.id > 0) go('detail?id=' + recipe.id) }
function missingLabel(items) { return items.slice(0, 6).map(item => item?.name + (Number.isFinite(Number(item?.grams)) && Number(item.grams) > 0 ? ' ' + Number(item.grams) + 'g' : '')).filter(Boolean).join('、') }
</script>
<style scoped>
.recipes { margin: 18rpx 0 }.section-label { color: #785d4e; font-size: 27rpx; font-weight: 700; margin: 0 0 10rpx 4rpx }.recipe { padding: 20rpx; margin-top: 13rpx; border-radius: 22rpx; background: #fffcf6; border: 1px solid #e1e2d5; box-shadow: 0 8rpx 22rpx rgba(65, 85, 61, .06) }.recipe-hero { display: flex; align-items: center; gap: 16rpx }.dish-mark { display: grid; place-items: center; height: 76rpx; width: 76rpx; border-radius: 20rpx; background: #fbf2e8; font-size: 41rpx }.recipe-main { min-width: 0; flex: 1 }.recipe-title { color: #4b3a32; font-size: 31rpx; font-weight: 700 }.recipe-intro { overflow: hidden; color: #785d4e; font-size: 23rpx; white-space: nowrap; text-overflow: ellipsis; margin-top: 5rpx }.match { min-width: 65rpx; color: #785d4e; font-size: 29rpx; font-weight: 700; text-align: right }.match text { display: block; font-size: 19rpx; font-weight: 400 }.recipe-meta { display: flex; flex-wrap: wrap; gap: 12rpx; margin-top: 15rpx; color: #785d4e; font-size: 23rpx }.recipe-meta text:not(:last-child)::after { content: '·'; margin-left: 12rpx; color: #dcc7b3 }.ingredients { display: flex; flex-wrap: wrap; gap: 8rpx; margin-top: 13rpx }.ingredient { padding: 6rpx 10rpx; border-radius: 8rpx; background: #f3f4ed; color: #785d4e; font-size: 21rpx }.missing { margin-top: 12rpx; padding: 9rpx 12rpx; border-radius: 10rpx; background: #fff1e7; color: #9c6040; font-size: 22rpx }.recipe-actions { display: flex; gap: 10rpx; margin-top: 16rpx }.action { flex: 1; padding: 13rpx; margin: 0; border-radius: 12rpx; background: #aa5835; color: #fff; font-size: 24rpx }.action.gentle { background: #f2e5d5; color: #aa5835 }
.recipe-reason { margin-top: 12rpx; color: #785d4e; font-size: 23rpx; line-height: 1.5 }
.flavors { margin-top: 8rpx; color: #8a6947; font-size: 22rpx; line-height: 1.5 }
.recipe-cover { display: block; width: 100%; height: 250rpx; margin-bottom: 14rpx; border-radius: 14rpx }
</style>
