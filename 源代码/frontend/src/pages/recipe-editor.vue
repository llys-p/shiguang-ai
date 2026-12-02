<template>
  <view class="page">
    <view class="heading">{{ recipeKey ? '编辑菜谱' : '新建菜谱' }}</view>
    <view v-if="loading" class="message">正在加载食材和厨具…</view>
    <view v-else-if="!catalog" class="message">
      {{ error }}
      <button class="small" @click="load">重试</button>
    </view>
    <template v-else>
      <view class="card">
        <view class="meta">菜谱名称</view>
        <input id="recipe-title" v-model="draft.title" class="field" maxlength="40" placeholder="例如 香菇蒸蛋" />
        <view class="meta">简介（可选）</view>
        <input v-model="draft.intro" class="field" maxlength="160" placeholder="记录口味或适合的场合" />
        <view class="row">
          <view class="column">
            <view class="meta">人数</view>
            <input v-model="draft.servings" class="field" type="number" placeholder="人数" />
          </view>
          <view class="column">
            <view class="meta">预计用时（分钟）</view>
            <input id="recipe-minutes" v-model="draft.minutes" class="field" type="number" placeholder="分钟" />
          </view>
        </view>
        <view class="meta">厨具（可选）</view>
        <view class="chips">
          <button
            v-for="tool in catalog.tools"
            :key="tool.id"
            class="chip"
            :class="{ picked: draft.tools.includes(tool.id) }"
            @click="toggleTool(tool.id)"
          >{{ tool.name }}</button>
        </view>
      </view>
      <view class="section">食材用量</view>
      <view v-for="(line, index) in draft.ingredients" :key="line.row" class="subline">
        <view class="row">
          <button class="small column" @click="chooseIngredient(line.row)">
            {{ ingredientName(line.id) }}　▾
          </button>
          <input v-model="line.grams" class="field grams" type="number" placeholder="克" />
          <button class="small" @click="draft.ingredients.splice(index, 1)">移除</button>
        </view>
        <view v-if="ingredientRow === line.row">
          <input v-model="ingredientSearch" class="field ingredient-search" placeholder="搜索食材名称" />
          <view v-if="!matchedIngredients.length" class="meta">未找到匹配食材</view>
          <scroll-view v-else scroll-y class="ingredient-options">
            <view class="chips">
              <button
                v-for="item in matchedIngredients"
                :key="item.id"
                class="chip"
                :class="{ picked: item.id === line.id }"
                @click="selectIngredient(line, item.id)"
              >{{ item.name }}</button>
            </view>
          </scroll-view>
        </view>
      </view>
      <button class="small add" @click="addIngredient()">添加食材</button>
      <view class="section">烹饪步骤</view>
      <view v-for="(step, index) in draft.steps" :key="step.row" class="card">
        <view class="row">
          <text>步骤 {{ index + 1 }}</text>
          <button class="small" @click="draft.steps.splice(index, 1)">移除</button>
        </view>
        <textarea v-model="step.text" class="field instruction" auto-height maxlength="300" placeholder="写下这一步做法" />
      </view>
      <button class="small" @click="addStep()">添加步骤</button>
      <view class="section">外部教程（可选）</view>
      <view class="card">
        <view class="meta">平台</view>
        <input id="tutorial-platform" v-model="draft.tutorial.platform" class="field" maxlength="40" placeholder="例如 哔哩哔哩、下厨房" />
        <view class="meta">教程链接</view>
        <input
          id="tutorial-url"
          v-model="draft.tutorial.url"
          class="field"
          maxlength="2048"
          placeholder="粘贴图文或视频的 http(s) 链接"
          @blur="draft.tutorial.url = $event.detail.value"
        />
        <view class="meta">作者（可选）</view>
        <input id="tutorial-author" v-model="draft.tutorial.author" class="field" maxlength="60" placeholder="填写原教程的作者" />
      </view>
      <view v-if="error" class="message">{{ error }}</view>
      <button class="primary" @click="save">保存菜谱</button>
    </template>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { api, getProfile, library, recipeIngredientOptions, saveAuthoredRecipe, toast } from '../kitchen'

const recipeKey = ref('')
const loading = ref(true)
const error = ref('')
const catalog = ref(null)
const ingredientOptions = ref([])
const ingredientRow = ref(0)
const ingredientSearch = ref('')
const matchedIngredients = computed(() =>
  ingredientOptions.value.filter(({ name }) => name.includes(ingredientSearch.value.trim())),
)
const draft = reactive({
  title: '',
  intro: '',
  minutes: '',
  servings: 2,
  ingredients: [],
  tools: [],
  steps: [],
  tutorial: { platform: '', url: '', author: '' },
})
let row = 0

function addIngredient(id = 0, grams = '') {
  draft.ingredients.push({ row: ++row, id, grams })
}

function addStep(text = '') {
  draft.steps.push({ row: ++row, text })
}

function ingredientName(id) {
  return ingredientOptions.value.find((item) => item.id === id)?.name || '选择食材'
}

function chooseIngredient(rowId) {
  ingredientSearch.value = ''
  ingredientRow.value = ingredientRow.value === rowId ? 0 : rowId
}

function selectIngredient(line, id) {
  line.id = id
  ingredientRow.value = 0
}

function toggleTool(id) {
  draft.tools = draft.tools.includes(id)
    ? draft.tools.filter((tool) => tool !== id)
    : [...draft.tools, id]
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    let existingIngredients = []
    if (recipeKey.value) {
      const entry = library().custom.find((item) => item.key === recipeKey.value && item.authored)
      if (!entry) throw new Error('本机没有找到这道自建菜谱。')
      const { dish, servings, ingredients, tools, steps, tutorial } = entry.detail
      existingIngredients = ingredients
      Object.assign(draft, {
        title: dish.title,
        intro: dish.intro,
        minutes: dish.minutes,
        servings,
        tools: tools.map(({ id }) => id),
        ingredients: [],
        steps: [],
      })
      ingredients.forEach(({ id, grams }) => addIngredient(id, grams))
      steps.forEach(addStep)
      if (tutorial) Object.assign(draft.tutorial, tutorial)
    } else if (!draft.ingredients.length) {
      draft.servings = getProfile().servings
      addIngredient()
      addStep()
    }
    const result = await api('/catalog')
    ingredientOptions.value = recipeIngredientOptions(result.ingredients, existingIngredients)
    catalog.value = result
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

onLoad((params) => {
  recipeKey.value = params.key ? decodeURIComponent(params.key) : ''
  load()
})

function save() {
  try {
    const entry = saveAuthoredRecipe(
      { ...draft, steps: draft.steps.map(({ text }) => text) },
      catalog.value,
      recipeKey.value,
    )
    toast('菜谱已保存')
    if (recipeKey.value) uni.navigateBack()
    else uni.redirectTo({ url: '/pages/detail?key=' + encodeURIComponent(entry.key) })
  } catch (e) {
    error.value = e.message
  }
}
</script>

<style scoped>
.field {
  width: 100%;
  box-sizing: border-box;
  background: #f2f1e7;
  border-radius: 10rpx;
  padding: 14rpx;
  margin: 6rpx 0 18rpx;
  height: 78rpx;
}
.column {
  flex: 1;
  min-width: 0;
}
.grams {
  width: 130rpx;
  margin: 0;
}
.ingredient-options {
  max-height: 300rpx;
}
.instruction {
  min-height: 100rpx;
  height: auto;
  margin-bottom: 0;
}
.add {
  margin-top: 18rpx;
}
</style>
