<template>
  <view class="plan-recipe">
    <button class="secondary" :disabled="blocked" @click="toggle">
      加入饮食计划
    </button>
    <view v-if="blocked" class="message">{{ conflictMessage }}</view>
    <view v-else-if="open" class="card">
      <view class="plan-field row">
        <text class="plan-label">日期</text>
        <picker mode="date" :value="date" @change="chooseDate">
          <view class="plan-date">{{ date }}　›</view>
        </picker>
      </view>
      <view class="plan-field">
        <view class="plan-label meal-label">餐次</view>
        <view class="chips">
          <button
            v-for="item in planMeals"
            :key="item.id"
            class="chip"
            :class="{ picked: meal === item.id }"
            :aria-pressed="meal === item.id"
            @click="chooseMeal(item.id)"
          >
            {{ item.label }}
          </button>
        </view>
      </view>
      <button class="primary" @click="save">保存安排</button>
      <view v-if="notice" class="message" aria-live="polite">{{ notice }}</view>
      <button
        class="small"
        @click="go('plan?date=' + encodeURIComponent(date))"
      >
        查看饮食计划
      </button>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { getProfile, go } from '../kitchen'
import { isPlanDate, planMeals, savePlanEntry, todayDate } from '../meal-plan'

const props = defineProps({
  detail: { type: Object, required: true },
  blocked: Boolean,
  initialDate: String,
  initialMeal: String,
})

const conflictMessage = '这道菜含当前忌口食材，无法加入饮食计划。'
const open = ref(false)
const date = ref(isPlanDate(props.initialDate) ? props.initialDate : todayDate())
const meal = ref(planMeals.some(({ id }) => id === props.initialMeal) ? props.initialMeal : 'dinner')
const notice = ref('')

function toggle() {
  open.value = !open.value
}

function chooseDate(event) {
  const value = event.detail.value
  if (!isPlanDate(value)) {
    notice.value = '请选择有效的日期。'
    return
  }
  date.value = value
  notice.value = ''
}

function chooseMeal(value) {
  meal.value = value
  notice.value = ''
}

function save() {
  try {
    const { avoid } = getProfile()
    const profileConflict = props.detail.ingredients.some((item) =>
      avoid.includes(item.id),
    )
    const { added } = savePlanEntry({
      date: date.value,
      meal: meal.value,
      detail: props.detail,
      blocked: props.blocked || profileConflict,
    })
    notice.value = added ? '已加入饮食计划。' : '这道菜已安排在所选餐次。'
  } catch (e) {
    notice.value = e.message
  }
}
</script>

<style scoped>
.plan-recipe {
  margin-top: 26rpx;
}
.plan-field {
  margin-bottom: 20rpx;
}
.plan-label {
  font-weight: 650;
}
.meal-label {
  margin-bottom: 12rpx;
}
.plan-date {
  padding: 12rpx 20rpx;
  border: 1px solid #ead8c2;
  border-radius: 40rpx;
  color: #4b3a32;
  font-size: 27rpx;
}
</style>
