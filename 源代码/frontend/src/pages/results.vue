<template>
  <view class="page">
    <view class="heading">这一餐可以做</view>
    <view v-if="q" class="meta">{{ q.servings }} 人份 · 按匹配度和缺口排序</view>
    <view v-if="loading" class="message">正在匹配菜谱…</view>
    <view v-else-if="error" class="message">
      {{ error }}
      <button class="small" @click="load">重试</button>
    </view>
    <view v-else-if="!matches.length" class="message">
      当前食材、厨具和忌口没有合适的组合。可以返回调整选择。
    </view>
    <template v-for="group in groups" :key="group.category">
      <view v-if="group.items.length" class="section">
        {{ group.label }} · {{ group.items.length }} 道
      </view>
      <view
        v-for="m in group.items"
        :key="m.dish.id"
        class="card"
        @click="go('detail?id=' + m.dish.id + '&servings=' + q.servings + (planDate ? '&planDate=' + planDate : ''))"
      >
        <image v-if="recipePhoto(m.dish.id, m.dish.title)" class="recipe-photo" :src="recipePhoto(m.dish.id, m.dish.title).src" mode="aspectFit" lazy-load />
        <view class="row">
          <text class="title">{{ m.dish.title }}</text>
          <text class="accent">{{ m.percent ? m.percent + '%' : '需补货' }}</text>
        </view>
        <view class="meta">
          {{ m.dish.minutes }} 分钟 · 已有 {{ m.matched.join('、') }}
        </view>
        <view v-if="m.substitutes.length" class="meta">
          替代搭配：{{ m.substitutes.join('、') }}
        </view>
        <view v-if="m.missing.length">
          <view v-for="line in m.missing" :key="line.id" class="meta">
            {{ line.role === 'SEASONING' ? '常备调味料 · ' : '' }}{{ line.name }}：
            需 {{ line.neededGrams }} 克，现有 {{ line.haveGrams }} 克，
            缺 {{ line.deficitGrams }} 克{{ line.substitutable ? '（可换食材）' : '' }}
          </view>
        </view>
        <view v-else class="meta">主食材已齐，可直接做　›</view>
      </view>
    </template>
    <button class="secondary" @click="back">调整选择</button>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { api, go, selection } from '../kitchen'
import { recipePhoto } from '../recipe-photos'
const q = ref(null),
  matches = ref([]),
  loading = ref(true),
  error = ref('')
let planDate = ''
const categoryLabels = [
  { category: 'READY_TO_COOK', label: '立即可做' },
  { category: 'EASY_SHOP', label: '简单补充' },
  { category: 'AI_FLEX', label: 'AI 灵活调整' },
]
const groups = computed(() =>
  categoryLabels.map(group => ({
    ...group,
    items: matches.value.filter(m => m.category === group.category),
  })),
)
async function load() {
  loading.value = true
  error.value = ''
  matches.value = []
  try {
    const query = selection()
    q.value = query
    matches.value = await api('/recommendations', query)
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
function back() {
  uni.navigateBack({ fail: () => go('select?resume=1') })
}
onLoad(params => { planDate = params?.planDate || ''; load() })
</script>
<style scoped>
.recipe-photo { display: block; width: 100%; height: 250rpx; margin-bottom: 16rpx; border-radius: 14rpx; background: #f8f0e5 }
</style>
