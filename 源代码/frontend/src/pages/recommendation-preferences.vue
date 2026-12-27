<template>
  <view class="page preference-page">
    <view class="heading">推荐偏好</view>
    <view class="meta">选一个模式，或按今天的心情调整。</view>
    <view v-if="error" class="message">{{ error }}</view>
    <view class="preset-grid">
      <button v-for="preset in presets" :key="preset.key" class="preset" :class="{ selected: mode === preset.key }" @click="applyPreset(preset)">{{ preset.label }}</button>
    </view>
    <view class="card">
      <view v-for="dimension in dimensions" :key="dimension.key" class="slider-row">
        <view class="row"><text>{{ dimension.label }}</text><text class="value">{{ normalized[dimension.key] }}%</text></view>
        <slider :value="weights[dimension.key]" min="0" max="100" step="1" activeColor="#6f9475" backgroundColor="#e8e7d9" @changing="change(dimension.key, $event)" @change="change(dimension.key, $event)" />
      </view>
      <view class="weight-bar"><view v-for="dimension in dimensions" :key="dimension.key" :style="{ width: normalized[dimension.key] + '%', background: colors[dimension.key] }" /></view>
      <view class="meta">拖动时会自动换算成百分比。</view>
    </view>
    <view class="section">推荐预览</view>
    <view v-if="previewBusy" class="meta">正在按冰箱里的食材挑选…</view>
    <view v-else-if="!preview.length" class="meta">冰箱有食材后，这里会展示真实菜谱的排序变化。</view>
    <view v-for="(item, index) in preview" :key="item.recipe.dish.id" class="preview-card card">
      <text class="rank">{{ index + 1 }}</text><view><view>{{ item.recipe.dish.title }}</view><view class="meta">{{ item.recipe.dish.minutes }} 分钟 · {{ item.recipe.percent }}% 食材匹配</view></view>
      <text class="score">{{ item.score }}</text>
    </view>
    <view class="meta">暂无可靠食材价格时，预算维度暂不计入排序；营养维度仅按食材类型参考，不代表热量或营养素实测。</view>
    <view class="actions"><button class="secondary" @click="applyPreset(presets[0])">恢复默认</button><button class="secondary" :disabled="!valid" @click="useOnce">仅本次使用</button></view>
    <button class="primary" :disabled="!valid || saving" @click="saveLongTerm">{{ saving ? '保存中…' : '保存为长期偏好' }}</button>
  </view>
</template>
<script setup>
import { computed, reactive, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { getProfile, go, toast } from '../kitchen'
import { cookingInventory } from '../household'
import { recentViews } from '../plaza'
import { effectiveGoal } from '../goal-periods'
import { todayDate } from '../meal-plan'
import { dimensions, presets, presetSettings, normalize, loadRecommendationPreference, saveRecommendationPreference, previewRecommendationPreference, setTemporaryRecommendation } from '../recommendation-preferences'
const mode = ref('balanced'), weights = reactive({ ...presetSettings().weights }), version = ref(0)
const error = ref(''), saving = ref(false), previewBusy = ref(false), preview = ref([]), candidates = ref([])
const colors = { taste: '#ba7351', nutrition: '#6f9475', pantry: '#86af87', budget: '#d7ac57', convenience: '#8ba9a5', exploration: '#a58eb7' }
const normalized = computed(() => normalize(weights))
const valid = computed(() => Object.values(weights).some(value => Number(value) > 0))
let requestId = 0
function applyPreset(preset) { mode.value = preset.key; Object.assign(weights, presetSettings(preset).weights); rerankPreview() }
function change(key, event) { weights[key] = Number(event.detail.value); mode.value = 'custom'; rerankPreview() }
function current() { return { mode: mode.value, weights: { ...weights }, version: version.value } }
function rerankPreview() {
  if (!valid.value) { preview.value = []; return }
  preview.value = candidates.value.map(item => {
    let points = 0, total = 0
    for (const dimension of dimensions) {
      const score = item.dimensions?.[dimension.key]
      const weight = Number(weights[dimension.key]) || 0
      if (score != null) { points += score * weight; total += weight }
    }
    return { ...item, score: Math.round((total ? points / total : item.recipe.percent) * 10) / 10 }
  }).sort((a, b) => b.score - a.score || b.recipe.percent - a.recipe.percent || a.recipe.dish.id - b.recipe.dish.id).slice(0, 4)
}
async function loadPreview() {
  if (!valid.value) { candidates.value = []; preview.value = []; return }
  const id = ++requestId, profile = getProfile(), stock = cookingInventory().stock || {}
  const ingredients = Object.keys(stock).map(Number).filter(key => key > 0 && stock[key] > 0)
  if (!ingredients.length) { candidates.value = []; preview.value = []; return }
  previewBusy.value = true
  try {
    const rows = await previewRecommendationPreference({
      query: { servings: profile.servings || 1, ingredients, tools: profile.tools, avoid: profile.avoid || [], stockGrams: stock, priorityIngredients: [] },
      temporary: current(), likedIngredients: profile.likes || [], dislikedIngredients: profile.dislikes || [],
      recentRecipeIds: recentViews(), goal: effectiveGoal(todayDate()),
    })
    if (id === requestId) { candidates.value = rows; rerankPreview() }
  } catch (e) { if (id === requestId) error.value = e.message || '预览暂时不可用' }
  finally { if (id === requestId) previewBusy.value = false }
}
function useOnce() { setTemporaryRecommendation(current()); toast('本次推荐已切换'); go('ai-workbench') }
async function saveLongTerm() {
  saving.value = true; error.value = ''
  try { const saved = await saveRecommendationPreference(current()); version.value = saved.version; setTemporaryRecommendation(null); toast('推荐偏好已保存'); go('personal') }
  catch (e) { error.value = e.message || '保存失败，请重试' }
  finally { saving.value = false }
}
onShow(async () => { try { const saved = await loadRecommendationPreference(); mode.value = saved.mode; version.value = saved.version; Object.assign(weights, saved.weights) } catch (e) { error.value = e.message || '设置读取失败' } loadPreview() })
</script>
<style scoped>
.preference-page { padding-bottom: 130rpx }.preset-grid { display:grid;grid-template-columns:repeat(3,1fr);gap:12rpx;margin:28rpx 0 }.preset { margin:0;padding:18rpx 5rpx;border:1px solid #dce5d6;border-radius:18rpx;background:#fffcf6;color:#45674d;font-size:24rpx }.preset.selected { background:#e3efdf;border-color:#6f9475;font-weight:700 }.slider-row{margin:14rpx 0}.slider-row .row{font-size:27rpx;font-weight:600}.value{color:#547b5b}.slider-row slider{margin:8rpx 0 12rpx}.weight-bar{display:flex;height:16rpx;overflow:hidden;border-radius:20rpx;margin:20rpx 0}.weight-bar view{height:100%;transition:width 180ms ease}.preview-card{display:flex;gap:17rpx;align-items:center;margin:10rpx 0;padding:17rpx;font-size:26rpx}.rank{color:#6f9475;font-weight:700}.score{margin-left:auto;color:#45674d;font-weight:700}.actions{display:flex;gap:12rpx}.actions button{flex:1;font-size:25rpx}.primary{width:100%}@media(prefers-reduced-motion:reduce){.weight-bar view{transition:none}}
</style>
