<template>
  <view class="goal-grid">
    <button v-for="item in options" :key="item.id" class="goal-option"
      :class="{ chosen: modelValue === item.id }" :aria-pressed="modelValue === item.id"
      @click="$emit('update:modelValue', item.id)">
      <view class="goal-name"><text>{{ item.label }}</text><text v-if="modelValue === item.id" class="check">✓</text></view>
      <view class="hint">{{ item.hint }}</view>
    </button>
  </view>
</template>
<script setup>
defineProps({ modelValue: String })
defineEmits(['update:modelValue'])
const options = [
  { id: 'WEIGHT', label: '减脂', hint: '循序渐进调整份量' },
  { id: 'FITNESS', label: '增肌', hint: '配合训练补充蛋白质' },
  { id: 'MAINTAIN', label: '维持', hint: '保持当前体重' },
  { id: 'BALANCE', label: '健康饮食', hint: '让每餐更丰富' },
]
</script>
<style scoped>
.goal-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16rpx }
.goal-option { width:100%; margin:0; padding:20rpx; text-align:left; background:#fffcf6; color:#493d32; border:2rpx solid #ebdfce; border-radius:26rpx; line-height:1.5 }
.chosen { background:#eaf2df; color:#315540; border-color:#769765 }
.goal-name { font-size:31rpx; font-weight:650; display:flex; justify-content:space-between }
.hint { font-size:23rpx; color:#71695c; margin-top:6rpx }
.check { color:#44734b }
</style>
