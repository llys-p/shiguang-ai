<template>
  <view class="page">
    <view class="heading">饮食画像</view>
    <view class="copy">
      每次开始搭配时会带入常用人数和厨具，推荐和替换食材会避开长期忌口。
    </view>
    <view v-if="loading" class="message">正在读取饮食画像…</view>
    <view v-else-if="loadError" class="message">
      {{ loadError }}
      <button class="small" @click="load">重试</button>
    </view>
    <template v-else>
      <view class="row servings-row">
        <text class="title">常用人数</text>
        <view class="row">
          <button
            class="small"
            :disabled="draft.servings <= 1"
            @click="draft.servings--"
          >
            −
          </button>
          <text>{{ draft.servings }} 人</text>
          <button
            class="small"
            :disabled="draft.servings >= 12"
            @click="draft.servings++"
          >
            ＋
          </button>
        </view>
      </view>
      <view>
        <view class="section">常用厨具</view>
        <view class="chips">
          <button
            v-for="item in catalog.tools"
            :key="item.id"
            class="chip"
            :class="{ picked: draft.tools.includes(item.id) }"
            @click="toggle('tools', item.id)"
          >
            {{ item.name }}
          </button>
        </view>
        <view v-if="!draft.tools.length" class="meta hint">
          请至少选择一件常用厨具。
        </view>
      </view>
      <button class="secondary" aria-label="展开或收起长期忌口" @click="showAvoid = !showAvoid">长期忌口 · 已选 {{ draft.avoid.length }} 种　{{ showAvoid ? '收起 ▲' : '展开 ▼' }}</button>
      <view v-if="showAvoid" class="card">
        <view class="meta">这些食材会在推荐和替换时持续避开。</view>
        <view class="chips"><button v-for="item in catalog.ingredients" :key="item.id" class="chip" :class="{ picked: draft.avoid.includes(item.id) }" @click="toggle('avoid', item.id)">{{ item.name }}</button></view>
      </view>
      <button class="secondary" @click="showPreferences = !showPreferences">{{ showPreferences ? '收起食材喜好' : '设置喜欢和不喜欢的食材' }}</button>
      <view v-if="showPreferences" class="card">
        <input v-model="preferenceSearch" class="field" placeholder="搜索食材" aria-label="搜索食材偏好" />
        <view v-for="item in filteredIngredients" :key="item.id" class="subline row">
          <text>{{ item.name }}</text>
          <view class="row"><button class="small" :class="{ picked: draft.likes.includes(item.id) }" @click="togglePreference('likes', item.id)">喜欢</button><button class="small" :class="{ picked: draft.dislikes.includes(item.id) }" @click="togglePreference('dislikes', item.id)">不喜欢</button></view>
        </view>
        <view class="meta">忌口始终优先于喜好。</view>
      </view>
      <button class="secondary" @click="showBody = !showBody">{{ showBody ? '收起身体资料' : '填写身体基础资料' }}</button>
      <view v-if="showBody" class="card">
        <view class="meta">身体资料按当前角色保存，用于 19 岁以上成人能量预测；已确认的计算版本保存在本机后端。</view>
        <view class="section">年龄、身高和体重</view>
        <view class="row"><input v-model="bodyDraft.age" class="field compact" type="number" placeholder="年龄（岁）" aria-label="年龄" /><input v-model="bodyDraft.heightCm" class="field compact" type="digit" placeholder="身高（厘米）" aria-label="身高" /><input v-model="bodyDraft.weightKg" class="field compact" type="digit" placeholder="体重（千克）" aria-label="基础体重" /></view>
        <view class="section">公式参数</view>
        <view class="meta">成人预测公式按两套生理参数建模；不方便提供时只显示范围，不自动生成摄入目标。</view>
        <view class="chips"><button v-for="item in formulaSexes" :key="item.id" class="chip" :class="{ picked: bodyDraft.formulaSex === item.id }" @click="bodyDraft.formulaSex = item.id">{{ item.label }}</button></view>
        <view class="section">活动情况 · 问卷初判或手动选择</view>
        <view class="row"><text>久坐工作/学习</text><switch :checked="bodyDraft.sedentary === true" @change="bodyDraft.sedentary = $event.detail.value" /></view>
        <view class="row"><input v-model="bodyDraft.averageSteps" class="field compact" type="number" placeholder="日均步数" aria-label="日均步数" /><input v-model="bodyDraft.workoutsPerWeek" class="field compact" type="number" placeholder="每周运动次数" aria-label="每周运动次数" /><input v-model="bodyDraft.workoutMinutes" class="field compact" type="number" placeholder="每次分钟" aria-label="每次运动时长" /></view>
        <view class="chips"><button v-for="item in movementOptions" :key="item.id" class="chip" :class="{ picked: bodyDraft.dailyMovement === item.id }" @click="bodyDraft.dailyMovement = item.id">{{ item.label }}</button></view>
        <view class="chips"><button v-for="item in workoutTypes" :key="item.id" class="chip" :class="{ picked: bodyDraft.workoutType === item.id }" @click="bodyDraft.workoutType = item.id">{{ item.label }}</button></view>
        <view class="chips"><button v-for="item in intensityOptions" :key="item.id" class="chip" :class="{ picked: bodyDraft.workoutIntensity === item.id }" @click="bodyDraft.workoutIntensity = item.id">{{ item.label }}</button></view>
        <view class="row"><text>规律力量训练</text><switch :checked="bodyDraft.strengthTraining === true" @change="bodyDraft.strengthTraining = $event.detail.value" /></view>
        <view class="meta">手动类别会覆盖问卷初判；类别是预测分组，不是实测活动系数。</view>
        <view class="chips"><button class="chip" :class="{ picked: !bodyDraft.activityLevel }" @click="bodyDraft.activityLevel = null">问卷初判</button><button v-for="item in activityLevels" :key="item.id" class="chip" :class="{ picked: bodyDraft.activityLevel === item.id }" @click="bodyDraft.activityLevel = item.id">{{ item.label }}</button></view>
        <view class="section">目标与可选身体指标</view>
        <view class="row"><input v-model="bodyDraft.targetWeightKg" class="field compact" type="digit" placeholder="目标体重 kg" aria-label="目标体重" /><input v-model="bodyDraft.bodyFatPercent" class="field compact" type="digit" placeholder="体脂率 %" aria-label="体脂率" /><input v-model="bodyDraft.waistCm" class="field compact" type="digit" placeholder="腰围 cm" aria-label="腰围" /></view>
        <view class="section">特殊情况</view>
        <view class="chips"><button v-for="item in specialCases" :key="item.id" class="chip" :class="{ picked: bodyDraft.special === item.id }" @click="bodyDraft.special = item.id">{{ item.label }}</button></view>
        <view v-if="bodyDraft.special == null" class="meta hint">请明确选择一项；未回答时不会进行能量估计。</view>
        <view class="meta">孕期、哺乳、病后护理或其他需要特殊营养安排时，不给出通用能量数值。</view>
      </view>
      <view v-if="energy" class="message"><view>计算状态：{{ energy.status }} · {{ energy.activityBasis }} · 可信度 {{ energy.confidence }}</view><view v-if="energy.tdeeKcal">静息消耗估算 {{ energy.reeKcal }} 千卡／日；预计总消耗 {{ energy.tdeeKcal }} 千卡／日；当前目标摄入 {{ energy.targetKcal ?? '未设置' }} 千卡／日。</view><view v-else-if="energy.tdeeLowKcal">成人公式范围 {{ energy.tdeeLowKcal }}～{{ energy.tdeeHighKcal }} 千卡／日；未设置摄入目标。</view><view v-for="note in energy.notes || []" :key="note" class="meta">{{ note }}</view></view>
      <view v-if="saveError" class="message">{{ saveError }}</view>
      <button
        class="primary save"
        :disabled="!draft.tools.length"
        @click="submit"
      >
        保存画像
      </button>
    </template>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { api, getProfile, saveProfile, toast } from '../kitchen'
import { readBodyProfile, saveBodyProfile } from '../body-profile'
import { estimateCurrentEnergy, saveCurrentEnergy } from '../energy'

const draft = ref(null)
const catalog = ref({ ingredients: [], tools: [] })
const loading = ref(true)
const loadError = ref('')
const saveError = ref('')
const bodyDraft = ref(null), energy = ref(null), showBody = ref(false), showPreferences = ref(false), showAvoid = ref(false)
const preferenceSearch = ref('')
const filteredIngredients = computed(() => catalog.value.ingredients.filter(item => item.name.includes(preferenceSearch.value.trim())))
const formulaSexes = [{ id: 'undisclosed', label: '不选择' }, { id: 'male', label: '男性公式' }, { id: 'female', label: '女性公式' }]
const activityLevels = [{ id: 'INACTIVE', label: '不活动' }, { id: 'LOW_ACTIVE', label: '低活动' }, { id: 'ACTIVE', label: '活动' }, { id: 'VERY_ACTIVE', label: '非常活跃' }]
const movementOptions = [{ id: 'LOW', label: '日常走动少' }, { id: 'MEDIUM', label: '日常走动一般' }, { id: 'HIGH', label: '日常走动多' }]
const workoutTypes = [{ id: 'NONE', label: '无运动' }, { id: 'STRENGTH', label: '力量' }, { id: 'CARDIO', label: '有氧' }, { id: 'MIXED', label: '混合' }]
const intensityOptions = [{ id: 'LOW', label: '低强度' }, { id: 'MEDIUM', label: '中强度' }, { id: 'HIGH', label: '高强度' }]
const specialCases = [{ id: 'none', label: '无特殊情况' }, { id: 'pregnant', label: '孕期' }, { id: 'nursing', label: '哺乳期' }, { id: 'care', label: '病后护理' }, { id: 'other', label: '其他特殊情况' }]
async function load() {
  loading.value = true
  loadError.value = ''
  try {
    draft.value = getProfile()
    const body = readBodyProfile()
    bodyDraft.value = { ...body, age: body.age ?? '', heightCm: body.heightCm ?? '', weightKg: body.weightKg ?? '', targetWeightKg: body.targetWeightKg ?? '', bodyFatPercent: body.bodyFatPercent ?? '', waistCm: body.waistCm ?? '', averageSteps: body.averageSteps ?? '', workoutsPerWeek: body.workoutsPerWeek ?? '', workoutMinutes: body.workoutMinutes ?? '' }
    energy.value = await estimateCurrentEnergy()
    catalog.value = await api('/catalog')
  } catch (e) {
    loadError.value = e.message
  } finally {
    loading.value = false
  }
}

function toggle(key, id) {
  const chosen = draft.value[key]
  draft.value[key] = chosen.includes(id)
    ? chosen.filter((value) => value !== id)
    : [...chosen, id]
  if (key === 'avoid' && draft.value.avoid.includes(id)) {
    draft.value.likes = draft.value.likes.filter(value => value !== id)
    draft.value.dislikes = draft.value.dislikes.filter(value => value !== id)
  }
}

function togglePreference(key, id) {
  const chosen = draft.value[key]
  draft.value[key] = chosen.includes(id) ? chosen.filter(value => value !== id) : [...chosen, id]
  if (draft.value[key].includes(id)) {
    const other = key === 'likes' ? 'dislikes' : 'likes'
    draft.value[other] = draft.value[other].filter(value => value !== id)
    draft.value.avoid = draft.value.avoid.filter(value => value !== id)
  }
}

async function submit() {
  saveError.value = ''
  try {
    saveProfile(draft.value)
    saveBodyProfile(bodyDraft.value)
    energy.value = bodyDraft.value.special == null ? null : await saveCurrentEnergy()
    toast('已保存饮食画像')
    if (getCurrentPages().length > 1) uni.navigateBack({ fail: () => uni.reLaunch({ url: '/pages/home' }) })
    else uni.reLaunch({ url: '/pages/home' })
  } catch (e) {
    saveError.value = e.message
  }
}

onShow(load)
</script>

<style scoped>
.servings-row {
  margin-top: 32rpx;
}
.hint {
  margin-top: 12rpx;
}
.save {
  margin-top: 40rpx;
}
.field { width: 100%; min-height: 70rpx; padding: 12rpx; box-sizing: border-box; background: #fff6e9; border-radius: 8rpx }
.compact { min-width: 0; flex: 1 }
</style>
