<template>
  <view class="page">
    <view class="heading">搭配这一餐</view>
    <view v-if="q" class="row">
      <text class="title">就餐人数</text>
      <view class="row">
        <button class="small" :disabled="q.servings <= 1" @click="q.servings--">
          −
        </button>
        <text>{{ q.servings }} 人</text>
        <button
          class="small"
          :disabled="q.servings >= 12"
          @click="q.servings++"
        >
          ＋
        </button>
      </view>
    </view>
    <view v-if="loading" class="message">正在读取食材…</view>
    <view v-if="pantryMode && !loading && !error" class="message">
      <view v-if="q.ingredients.length">已选中冰箱食材，缺多少会按人数算好。</view>
      <view v-if="unmatched.length">待收录的食材暂不参与匹配（{{ unmatched.join('、') }}）。</view>
      <view v-if="!q.ingredients.length">冰箱里没有可匹配的食材。你也可以手动选择食材查找菜谱。</view>
    </view>
    <view v-if="error" class="message">
      {{ error }}
      <button class="small" @click="load">重试</button>
    </view>
    <template v-else-if="!loading && q">
      <view class="section">手边的食材</view>
      <view class="meta">已选 {{ q.ingredients.length }} 种</view>
      <input v-model="ingredientSearch" class="search" placeholder="搜索食材，如番茄" aria-label="搜索手边食材" />
      <view v-for="category in visibleCategories" :key="category.id">
        <view class="category-title">{{ category.label }}</view>
        <view class="chips">
          <button
            v-for="item in category.items"
            :key="item.id"
            class="chip"
            :class="{ picked: q.ingredients.includes(item.id) }"
            @click="toggle('ingredients', item.id)"
          >
            {{ item.name }}
          </button>
        </view>
      </view>
      <view v-if="!visibleCategories.length" class="meta">没有找到这个食材，可以在「我的冰箱」添加。</view>
      <view class="section">必须使用（可选）</view>
      <view class="meta">只勾选这餐一定要用的食材；多选会缩小结果。其余已选食材仍作为可选库存参与评分。</view>
      <view class="chips">
        <button v-for="id in priorityOptions" :key="id" class="chip"
          :class="{ picked: q.mustUse.includes(id) }" @click="toggleMust(id)">
          {{ ingredientName(id) }}{{ q.mustUse.includes(id) ? ' · 必须 ✓' : ' · 设为必须' }}
        </button>
      </view>
      <view class="section">优先消耗（可选）</view>
      <view class="meta">选几种想先吃掉的食材。</view>
      <view class="chips">
        <button
          v-for="id in priorityOptions"
          :key="id"
          class="chip"
          :class="{ picked: q.priorityIngredients.includes(id) }"
          @click="togglePriority(id)"
        >
          {{ ingredientName(id) }}{{ q.priorityIngredients.includes(id) ? ' · 优先 ✓' : ' · 设为优先' }}
        </button>
      </view>
      <view class="section">可用厨具</view>
      <view class="chips"><button v-for="item in catalog.tools" :key="item.id" class="chip" :class="{ picked: q.tools.includes(item.id) }" @click="toggle('tools', item.id)">{{ item.name }}</button></view>
      <button class="secondary expand" aria-label="展开或收起这餐忌口" @click="showAvoid = !showAvoid">这餐忌口 · 已选 {{ q.avoid.length + longTermAvoid.length }} 种　{{ showAvoid ? '收起 ▲' : '展开 ▼' }}</button>
      <view v-if="!showAvoid && longTermAvoid.length" class="meta">已避开档案里的忌口和过敏食材。</view>
      <view v-if="showAvoid" class="avoid-panel">
        <view class="meta">长期忌口和过敏食材只能在饮食偏好中修改。</view>
        <view class="chips">
          <button v-for="item in catalog.ingredients" :key="item.id" class="chip" :class="{ picked: q.avoid.includes(item.id), locked: longTermAvoid.includes(item.id) }" :disabled="longTermAvoid.includes(item.id)" @click="toggle('avoid', item.id)">{{ item.name }}{{ allergies.includes(item.id) ? ' · 过敏' : longTermAvoid.includes(item.id) ? ' · 长期忌口' : '' }}</button>
        </view>
      </view>
      <view class="meta foot">匹配主食材。油、盐和水按需自备。</view>
      <view v-if="saveError" class="message">{{ saveError }}</view>
      <button
        class="primary"
        :disabled="!q.ingredients.length || !q.tools.length"
        @click="submit"
      >
        查看推荐
      </button>
    </template>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { cookingInventory, pantryForCatalog, readHousehold, replaceStock } from '../household'
import { groupIngredients } from '../ingredient-groups'
import {
  api,
  getProfile,
  go,
  newMealSelection,
  saveSelection,
  submittedMealSelection,
} from '../kitchen'
const q = ref(null)
const ingredientSearch = ref(''), showAvoid = ref(false)
const longTermAvoid = ref([])
const allergies = ref([])
const unmatched = ref([])
const catalog = ref({ ingredients: [], tools: [] }),
  error = ref(''),
  saveError = ref(''),
  loading = ref(true)
let resume = false
let allowPantry = true
const pantryMode = ref(false)
let planDate = ''
const visibleCategories = computed(() => groupIngredients(catalog.value.ingredients.filter(item => item.name.includes(ingredientSearch.value.trim()))))
const priorityOptions = computed(() => q.value.ingredients)
const ingredientName = id => catalog.value.ingredients.find(item => item.id === id)?.name || ''
function togglePriority(id) {
  const list = q.value.priorityIngredients
  q.value.priorityIngredients = list.includes(id)
    ? list.filter(value => value !== id)
    : [...list, id]
}
function toggleMust(id) {
  const list = q.value.mustUse || []
  q.value.mustUse = list.includes(id) ? list.filter(value => value !== id) : [...list, id]
}
function toggle(key, id) {
  if (key === 'avoid' && longTermAvoid.value.includes(id)) return
  const removing = q.value[key].includes(id)
  if (key === 'ingredients') {
    delete q.value.stockGrams
    pantryMode.value = false
    if (removing) q.value.priorityIngredients = q.value.priorityIngredients.filter(value => value !== id)
    if (removing) q.value.mustUse = q.value.mustUse.filter(value => value !== id)
  }
  const chosen = q.value[key]
  q.value[key] = removing
    ? chosen.filter((value) => value !== id)
    : [...chosen, id]
}
async function load() {
  loading.value = true
  error.value = ''
  try {
    catalog.value = await api('/catalog')
    if (!q.value) {
      const profile = getProfile()
      longTermAvoid.value = profile.avoid
      allergies.value = profile.allergies
      const query = resume ? submittedMealSelection() : newMealSelection()
      if (!resume && allowPantry) {
        const household = readHousehold()
        const ingredients = catalog.value.ingredients
        let matched = pantryForCatalog(household, ingredients)
        if (matched.custom.length !== household.custom.length) matched = replaceStock(matched.stock, matched.custom, matched.customLinks)
        matched = cookingInventory(matched)
        const inStock = ingredients.filter(item => matched.stock[item.id] > 0).map(item => item.id)
        if (inStock.length || pantryMode.value) {
          pantryMode.value = true
          query.ingredients = inStock
          query.priorityIngredients = matched.priority.filter(id=>inStock.includes(id))
          query.stockGrams = Object.fromEntries(inStock.map(id => [id, matched.stock[id]]))
          unmatched.value = matched.custom.filter(item => item.grams > 0).map(item => item.name)
        }
      }
      q.value = query
    }
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
function submit() {
  saveError.value = ''
  try {
    saveSelection(q.value)
    go('results' + (planDate ? '?planDate=' + planDate : ''))
  } catch (e) {
    saveError.value = e.message
  }
}
onLoad((params) => {
  // A cached uni-app page instance can be opened again for a new meal.
  // Clear its previous one-meal avoid list before loading fresh defaults.
  q.value = null
  showAvoid.value = false
  ingredientSearch.value = ''
  unmatched.value = []
  resume = params?.resume === '1'
  pantryMode.value = params?.pantry === '1'
  allowPantry = params?.pantry !== '0'
  planDate = params?.planDate || ''
  load()
})
let showCount = 0
onShow(() => {
  // uni-app may reuse the same selection page after returning from results.
  // A fresh meal must not inherit the previous meal's temporary avoid list.
  if (showCount++ === 0 || resume) return
  q.value = null
  load()
})
</script>
<style scoped>
.foot {
  margin-top: 32rpx;
}
.search { box-sizing: border-box; width: 100%; padding: 16rpx; margin: 18rpx 0; border-radius: 10rpx; background: #fff6e9 }
.category-title { margin: 22rpx 0 12rpx; color: #4b3a32; font-size: 28rpx; font-weight: 650 }
.expand { margin-top: 32rpx; text-align: left }
.avoid-panel { margin-top: 12rpx }
.chip.locked[disabled] {
  background: #f7e9d8;
  color: #4b3a32;
  border-color: #ead8c2;
}
</style>
