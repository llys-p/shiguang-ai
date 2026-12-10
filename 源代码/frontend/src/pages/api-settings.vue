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
    <view class="section">使用说明</view>
    <view class="copy">Key 只保存在当前浏览器或小程序的本机存储中，不随角色数据导出，也不写入项目文件。AI 请求会把 Key 送到当前连接的食光后端，由后端调用 DeepSeek。首次实际提问才能验证 Key 是否可用。</view>
    <view class="copy">手机网页预览仅供同一可信 Wi-Fi 下体验；共享或公开部署时应使用 HTTPS 和正式账号。请不要把 Key 发给组员或写进共享压缩包，每个人可填写自己的 Key。</view>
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
