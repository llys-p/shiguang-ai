<template>
  <view class="draft-card">
    <view class="draft-head">
      <view class="draft-title">{{ draft.title }}</view>
      <text class="draft-badge">AI 共创草案</text>
    </view>
    <view v-if="draft.intro" class="draft-intro">{{ draft.intro }}</view>
    <button v-if="draft.sourceUrl" class="draft-source" @click="openSource">参考教程：{{ draft.sourceCredit || '查看原网页' }}　↗</button>
    <view class="draft-meta">
      <text v-if="draft.cuisine">{{ draft.cuisine }} · </text>
      <text v-if="draft.flavor">{{ draft.flavor }} · </text>
      <text>{{ draft.servings }} 人份 · 约 {{ totalMinutes }} 分钟</text>
    </view>
    <view v-if="draft.nutrition && draft.nutrition.kcal != null" class="draft-nutrition">
      每份约 {{ draft.nutrition.kcal }} 千卡 · 蛋白质 {{ draft.nutrition.proteinGrams }}g · 脂肪 {{ draft.nutrition.fatGrams }}g · 碳水 {{ draft.nutrition.carbsGrams }}g
    </view>
    <view v-else class="draft-nutrition muted">营养数据待补充核算</view>
    <view v-if="draft.nutrition && draft.nutrition.missing && draft.nutrition.missing.length" class="draft-missing">
      未计入（暂无营养数据）：{{ draft.nutrition.missing.join('、') }}
    </view>
    <view class="draft-sub">食材（{{ draft.servings }} 人份）</view>
    <view class="draft-ingredients">
      <text v-for="(item, idx) in draft.ingredients" :key="idx" class="draft-chip">{{ item.name }} {{ item.grams }}g</text>
    </view>
    <view class="draft-sub">做法</view>
    <view v-for="(step, idx) in (draft.steps || []).slice(0, 3)" :key="idx" class="draft-step">{{ idx + 1 }}. {{ step }}</view>
    <view v-if="(draft.steps || []).length > 3" class="draft-more">还有 {{ draft.steps.length - 3 }} 步，保存后可查看完整教程</view>
    <view class="draft-actions">
      <button class="draft-btn ghost" :disabled="busy" @click="emit('open', draft, 'edit')">调整 / 看完整步骤</button>
      <button class="draft-btn ghost" :disabled="busy" @click="emit('open', draft, 'detail')">查看做法</button>
      <button class="draft-btn solid" :disabled="busy" @click="emit('select', draft)">{{ busy ? '保存中…' : '选择这道' }}</button>
    </view>
    <view class="draft-tip">保存后加入「我的原创菜谱」，不会自动进入公共菜谱库。</view>
  </view>
</template>
<script setup>
import { computed } from 'vue'
import { toast } from '../../kitchen'
const props = defineProps({ draft: { type: Object, required: true }, busy: { type: Boolean, default: false } })
const emit = defineEmits(['open', 'select'])
const totalMinutes = computed(() => (Number(props.draft.prepMinutes) || 0) + (Number(props.draft.cookMinutes) || 0))
function openSource() {
  const url = props.draft.sourceUrl
  if (!/^https?:\/\//.test(url || '')) return
  // #ifdef H5
  window.open(url, '_blank', 'noopener,noreferrer')
  // #endif
  // #ifdef MP-WEIXIN
  uni.setClipboardData({ data: url, success: () => toast('已复制教程链接，可在浏览器打开') })
  // #endif
}
</script>
<style scoped>
.draft-card{margin:10rpx 0;padding:22rpx;border:1px solid #dbe5d5;border-radius:20rpx;background:#f8fbf5}
.draft-head{display:flex;align-items:center;justify-content:space-between;gap:10rpx}.draft-title{color:#254c38;font-size:32rpx;font-weight:700;line-height:1.35}.draft-badge{flex:none;padding:4rpx 12rpx;border-radius:99rpx;background:#e0eee0;color:#3c7348;font-size:20rpx}
.draft-intro{margin:10rpx 0 6rpx;color:#5e715f;font-size:24rpx;line-height:1.6}.draft-meta{color:#748271;font-size:22rpx;line-height:1.5}.draft-nutrition{margin-top:10rpx;padding:10rpx 14rpx;border-radius:12rpx;background:#fff;color:#315c44;font-size:22rpx;line-height:1.55}.draft-nutrition.muted{color:#8a9787}
.draft-source{margin:8rpx 0;padding:0;border:0;background:transparent;color:#315c44;font-size:21rpx;text-align:left;line-height:1.5;white-space:normal;word-break:break-all}
.draft-missing{margin-top:6rpx;color:#946338;font-size:21rpx;line-height:1.5}.draft-sub{margin:14rpx 0 8rpx;color:#36533e;font-size:23rpx;font-weight:650}.draft-ingredients{display:flex;flex-wrap:wrap;gap:8rpx}.draft-chip{padding:6rpx 12rpx;border-radius:99rpx;background:#edf4e8;color:#466847;font-size:21rpx}.draft-step{margin:6rpx 0;color:#3d5644;font-size:23rpx;line-height:1.6}.draft-more{margin:6rpx 0;color:#82907e;font-size:21rpx}
.draft-actions{display:flex;gap:8rpx;margin-top:16rpx}.draft-btn{min-width:0;flex:1;margin:0;padding:14rpx 4rpx;border-radius:14rpx;font-size:23rpx;line-height:1.3}.draft-btn.ghost{border:1px solid #cfdccb;background:#fff;color:#315c44}.draft-btn.solid{border:0;background:#315c44;color:#fff}.draft-btn[disabled]{opacity:.5}.draft-tip{margin-top:10rpx;color:#82907e;font-size:20rpx;line-height:1.5}
</style>
