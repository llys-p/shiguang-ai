<template>
  <view class="page">
    <view class="heading">我的菜谱</view>
    <button class="secondary" @click="go('recipe-editor')">新建菜谱</button>
    <view class="chips">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="chip"
        :class="{ picked: tab === t.key }"
        @click="tab = t.key"
      >
        {{ t.name }} · {{ lib[t.key].length }}
      </button>
    </view>
    <view v-if="!lib[tab].length" class="message">
      {{
        tab === 'custom'
          ? '自己创建或确认食材替换后，菜谱会出现在这里。'
          : '在菜谱详情点「收藏菜谱」，下次就能在这里找到。'
      }}
    </view>
    <view
      v-for="item in rows"
      :key="item.path"
      class="card"
      @click="go(item.path)"
    >
      <image v-if="recipePhoto(item.detail.dish.id, item.detail.dish.title)" class="recipe-cover" :src="recipePhoto(item.detail.dish.id, item.detail.dish.title).src" mode="aspectFit" lazy-load />
      <view class="title">{{ item.detail.dish.title }}</view>
      <view class="meta">
        {{ item.detail.batchText || (item.detail.servings+' 人份') }} · {{ item.detail.dish.minutes }} 分钟　›
      </view>
      <view v-if="item.detail.tutorial" class="meta">
        教程来源 · {{ item.detail.tutorial.platform }}
      </view>
    </view>
    <view class="meta">作者食谱收藏和自定义菜谱按角色保存在本机；原内置菜谱收藏继续同步。</view>
  </view>
</template>
<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { library, go } from '../kitchen'
import { loadFavorites } from '../plaza'
import { recipePhoto } from '../recipe-photos'
const lib = ref(library()),
  tab = ref('favorites')
const tabs = [
  { key: 'favorites', name: '收藏' },
  { key: 'custom', name: '自定义' },
]
onShow(() => {
  const updated = library()
  if (lib.value.custom.length !== updated.custom.length) tab.value = 'custom'
  lib.value = updated
  loadFavorites().then(() => { lib.value = library() }).catch(() => {})
})
const rows = computed(() =>
  tab.value === 'custom'
    ? lib.value.custom.map((c) => ({
        detail: c.detail,
        path: 'detail?key=' + encodeURIComponent(c.key),
      }))
    : lib.value.favorites.map((d) => ({
        detail: d,
        path: 'detail?id=' + d.dish.id + '&servings=' + d.servings,
      })),
)
</script>
<style scoped>
.recipe-cover { display: block; width: 100%; height: 230rpx; margin-bottom: 14rpx; border-radius: 14rpx; background: #f8f0e5 }
</style>
