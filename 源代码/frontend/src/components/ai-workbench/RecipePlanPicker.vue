<template>
  <view class="mask" @click.self="emit('close')">
    <view class="dialog" role="dialog" aria-label="将这道菜加入饮食计划">
      <view class="heading">将这道菜加入饮食计划</view>
      <view class="recipe">菜谱：{{ recipe.title }}</view>
      <view class="field-label">选择日期</view>
      <picker mode="date" :value="date" :start="today" @change="chooseDate">
        <view class="date-field">{{ date }}　›</view>
      </picker>
      <view class="field-label">选择餐次</view>
      <view class="meals">
        <button v-for="item in planMeals" :key="item.id" class="meal-option"
          :class="{ selected: meal === item.id }" :aria-pressed="meal === item.id"
          @click="meal = item.id">{{ item.label }}</button>
      </view>
      <view class="meta">同一餐次可以有多道菜；重复菜谱会提示，原有菜品不会被覆盖。</view>
      <view v-if="error" class="error" aria-live="polite">{{ error }}</view>
      <view class="actions">
        <button class="cancel" :disabled="saving" @click="emit('close')">取消</button>
        <button class="confirm" :disabled="saving" @click="confirm">{{ saving ? '正在加入…' : '确认加入' }}</button>
      </view>
    </view>
  </view>
</template>
<script setup>
import { ref } from 'vue'
import { addBuiltinPlan } from '../../guest-plan'
import { getProfile } from '../../kitchen'
import { isPlanDate, planMeals, todayDate } from '../../meal-plan'

const props = defineProps({ recipe: { type: Object, required: true } })
const emit = defineEmits(['close', 'added'])
const today = todayDate()
const date = ref(today)
const meal = ref('dinner')
const saving = ref(false)
const error = ref('')

function chooseDate(event) {
  const value = event.detail.value
  if (!isPlanDate(value) || value < today) { error.value = '请选择今天或未来日期。'; return }
  date.value = value
  error.value = ''
}
async function confirm() {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    const servings = Number.isInteger(props.recipe.servings) ? props.recipe.servings : getProfile().servings
    const saved = await addBuiltinPlan({ recipeId: props.recipe.id, date: date.value, meal: meal.value, servings })
    emit('added', saved)
  } catch (e) { error.value = e.message || '未能加入饮食计划。' }
  finally { saving.value = false }
}
</script>
<style scoped>
.mask{position:fixed;z-index:40;inset:0;display:flex;align-items:center;justify-content:center;padding:24rpx;background:rgba(28,43,32,.45)}
.dialog{box-sizing:border-box;width:100%;max-width:560px;padding:30rpx;border-radius:25rpx;background:#fffdf7;box-shadow:0 24rpx 70rpx rgba(22,43,26,.25)}
.heading{font-size:36rpx;font-weight:700;color:#254c38}.recipe{margin:16rpx 0 26rpx;color:#42624b;font-size:29rpx}.field-label{margin:18rpx 0 9rpx;font-weight:650;color:#334e3a;font-size:27rpx}.date-field{padding:16rpx;border:1px solid #d7ddcf;border-radius:13rpx;color:#254c38}.meals{display:flex;gap:10rpx}.meal-option{min-width:0;flex:1;margin:0;padding:12rpx 6rpx;border:1px solid #d7ddcf;border-radius:13rpx;background:#fff;color:#315c44;font-size:26rpx}.meal-option.selected{background:#315c44;color:#fff}.meta{margin:20rpx 0;font-size:22rpx;color:#718071;line-height:1.5}.error{margin:12rpx 0;color:#a44c36;font-size:24rpx}.actions{display:flex;gap:12rpx}.cancel,.confirm{min-width:0;flex:1;margin:0;padding:14rpx;border-radius:14rpx;font-size:26rpx}.cancel{background:#eaece3;color:#45614a}.confirm{background:#315c44;color:white}
</style>
