<template>
  <view class="page">
    <view class="heading">API 设置</view>
    <view class="card setup-card">
      <view class="title">DeepSeek</view>
      <view class="meta">在自己的设备上填写 API Key，保存后去「AI智能推荐」提问即可使用。</view>
      <view class="status">{{ saved ? '已在本机填写 Key' : '尚未填写 Key' }}</view>
      <input v-model="draft" class="key-input" type="password" password
        placeholder="粘贴以 sk- 开头的 API Key" maxlength="200" autocomplete="off" />
      <button class="primary" @click="save">保存到本机</button>
      <button v-if="saved" class="secondary" @click="remove">清除本机 Key</button>
      <view v-if="notice" class="message">{{ notice }}</view>
      <view v-if="error" class="message">{{ error }}</view>
    </view>
    <view class="meta">Key 保存在当前设备。提问时会经食光服务发送给 DeepSeek，首次提问可验证是否可用。请使用可信网络，并妥善保管 Key。</view>
    <button class="secondary" @click="go('ai-workbench')">去 AI 智能推荐</button>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { clearAiKey, hasAiKey, saveAiKey } from '../ai-settings'
import { go } from '../kitchen'

const draft = ref('')
const saved = ref(false)
const notice = ref('')
const error = ref('')
onShow(() => { saved.value = hasAiKey(); draft.value = ''; notice.value = ''; error.value = '' })

function save() {
  notice.value = ''
  error.value = ''
  try {
    saveAiKey(draft.value)
    draft.value = ''
    saved.value = true
    notice.value = '已保存。现在可以去 AI 智能推荐提问。'
  } catch (e) { error.value = e.message }
}
function remove() {
  try {
    clearAiKey()
    draft.value = ''
    saved.value = false
    error.value = ''
    notice.value = '已清除本机 Key。'
  } catch (e) { error.value = e.message }
}
</script>

<style scoped>
.setup-card { padding: 26rpx }
.status { margin: 24rpx 0 12rpx; color: #4b3a32; font-weight: 650 }
.key-input { width: 100%; height: 88rpx; box-sizing: border-box; padding: 22rpx; margin: 12rpx 0 24rpx; border: 1px solid #dcc7b3; border-radius: 14rpx; background: #fff; }
.copy { margin: 16rpx 0; line-height: 1.65 }
.primary, .secondary { margin-top: 16rpx }
</style>
