<template>
  <view class="page">
    <view v-if="loading" class="message">正在打开菜谱…</view>
    <view v-else-if="!detail" class="message">
      {{ error }}
      <button class="small" @click="load">重试</button>
    </view>
    <template v-else>
      <view class="meta">
        {{
          planKey ? '计划中的菜谱' : customKey ? '我的自定义菜谱' : sourceLabel
        }}
        · {{ detail.servings }} 人份
      </view>
      <view class="heading">{{ detail.dish.title }}</view>
      <view v-if="photo" class="recipe-photo-wrap">
        <image class="recipe-photo" :src="photo.src" mode="widthFix" />
        <view v-if="photo.kind === 'generated'" class="photo-credit">AI 生成菜品示意图 · 实际成品可能不同</view>
        <view v-else class="photo-credit">菜品示例照片 · {{ photo.author }} · {{ photo.license }}</view>
        <button v-if="photo.source" class="photo-source" @click="openPhotoSource">查看照片来源</button>
      </view>
      <view class="copy">{{ detail.dish.intro }}</view>
      <view class="meta">
        {{ detail.dish.minutes }} 分钟 ·
        {{ detail.tools.map((t) => t.name).join('、') || '厨具未指定' }}
      </view>
      <view v-if="videoPreview" class="card video-preview-card">
        <view class="title">这道菜的视频预览</view>
        <video
          v-if="videoSrc && !videoError"
          class="recipe-video"
          :src="videoSrc"
          :poster="videoPreview.frames[0].src"
          :title="detail.dish.title"
          object-fit="contain"
          controls
          @error="videoError = true"
        />
        <image
          v-else
          class="video-storyboard"
          :src="videoPreview.frames[selectedFrame].src"
          mode="aspectFill"
        />
        <view v-if="videoError" class="meta">视频暂时无法播放，可先查看下方关键画面。</view>
        <view v-else-if="videoSrc" class="meta">24 秒烹饪演示 · 用量和步骤以本页文字为准</view>
        <view v-else class="meta">视频暂不可播放 · 先看四张关键画面</view>
        <view v-if="!videoSrc || videoError" class="video-frame-list">
          <view
            v-for="(frame, index) in videoPreview.frames"
            :key="frame.src"
            class="video-frame"
            :class="{ active: selectedFrame === index }"
            @click="selectedFrame = index"
          >
            <image :src="frame.src" mode="aspectFill" />
            <text>{{ frame.label }}</text>
          </view>
        </view>
        <view v-if="!videoSrc || videoError" class="meta">AI 生成分镜示意图；实际视频与成品可能不同。</view>
      </view>
      <view v-if="!isSnapshot" class="serving-control">
        <text>按人数调整食材</text>
        <button class="small" :disabled="loading || detail.servings <= 1" @click="changeServings(-1)">−</button>
        <text>{{ detail.servings }} 人</text>
        <button class="small" :disabled="loading || detail.servings >= 12" @click="changeServings(1)">＋</button>
      </view>
      <view v-if="allergens.length" class="message">过敏提醒 · 含{{ allergens.join('、') }}，请勿食用。</view>
      <view v-if="conflict.length" class="message">
        含本餐忌口食材：{{ conflict.join('、') }}
      </view>
      <view class="section">食材准备与冰箱核对</view>
      <view
        v-for="line in detail.ingredients"
        :key="line.id"
        class="subline row"
      >
        <view><text>{{ line.name }}　{{ line.grams }} 克</text><view class="stock-note" :class="{ short: stockFor(line.id) < line.grams }">{{ stockFor(line.id) >= line.grams ? '冰箱够用' : '冰箱有 ' + stockFor(line.id) + ' 克 · 还缺 ' + (line.grams - stockFor(line.id)) + ' 克' }}</view></view>
        <button
          v-if="!isSnapshot && !detail.flavorExtras?.some(extra => extra.id === line.id)"
          class="small"
          :disabled="busy"
          @click="suggest(line)"
        >
          换食材
        </button>
      </view>
      <view class="meta">油、盐和水按步骤酌量使用。</view>
      <view v-if="detail.sourceNote" class="meta">可选调料请自备。</view>
      <view class="meta">库存取自当前设备的家庭冰箱；没有登记的食材显示为 0 克，实际下厨前请核对。</view>
      <view class="card tutorial-note">
        <view class="title">烹饪前准备</view>
        <view class="copy">{{ guidance?.prep || detail.steps?.[0] || '先核对食材和厨具，洗净食材，再按步骤切配。' }}</view>
      </view>
      <view v-if="detail.flavorTips?.length" class="card">
        <view class="title">按这餐口味调整</view>
        <view v-for="(tip, index) in detail.flavorTips" :key="index" class="copy">{{ tip }}</view>
      </view>
      <view v-if="busy" class="message">正在为{{ swapping }}搭配替代食材…</view>
      <view v-if="error" class="message">{{ error }}</view>
      <view v-if="offer" class="card">
        <view class="accent">{{ offer.source }}</view>
        <view class="title">{{ offer.preview.dish.title }}</view>
        <view class="copy">{{ offer.note }}</view>
        <view class="meta">
          调整后：{{
            offer.preview.ingredients
              .map((i) => i.name + ' ' + i.grams + ' 克')
              .join('、')
          }}
        </view>
        <button class="small" @click="editing = !editing">
          {{ editing ? '收起编辑' : '编辑名称和做法' }}
        </button>
        <view v-if="editing">
          <view class="meta">菜谱名称</view>
          <input
            v-model="offer.preview.dish.title"
            class="field"
            maxlength="40"
            placeholder="给这道菜起个名字"
          />
          <view v-for="(_, i) in offer.preview.steps" :key="i">
            <view class="meta">步骤 {{ i + 1 }}</view>
            <textarea
              v-model="offer.preview.steps[i]"
              class="field instruction"
              auto-height
              maxlength="300"
            />
          </view>
        </view>
        <view
          v-else
          v-for="(s, i) in offer.preview.steps"
          :key="i"
          class="step"
        >
          <text class="num">{{ i + 1 }}</text>
          {{ s }}
        </view>
        <button class="primary" @click="confirm">确认保存为自定义菜谱</button>
        <button class="secondary" @click="offer = null">取消</button>
      </view>
      <view class="section">烹饪步骤</view>
      <view v-for="(step, i) in detail.steps" :key="i" class="step">
        <text class="num">{{ i + 1 }}</text>
        {{ step }}
      </view>
      <view v-if="guidance" class="card tutorial-note">
        <view class="title">火候与口感技巧</view><view class="copy">{{ guidance.tip }}</view>
        <view class="title sub-title">常见失误与补救</view><view class="copy">{{ guidance.fix }}</view>
        <view class="title sub-title">保存与重新加热</view><view class="copy">{{ guidance.storage }}</view>
      </view>
      <view v-if="safetyNote" class="card tutorial-note"><view class="title">熟透与食品安全</view><view class="copy">{{ safetyNote }}</view></view>
      <button class="secondary" @click="toggleNutrition">{{ nutritionOpen ? '收起营养详情' : '查看营养详情' }}</button>
      <view v-if="nutritionOpen" class="card nutrition-info">
        <view class="title">每人一份 · 营养参考值</view>
        <view v-if="nutritionError" class="message">{{ nutritionError }}<button class="small" @click="loadNutrition">重试</button></view>
        <view v-else-if="!nutrition" class="meta">正在读取营养信息…</view>
        <template v-else>
          <view v-if="nutrition.complete" class="copy">约 {{ nutrition.total.kcal }} kcal · 蛋白质 {{ nutrition.total.protein }} g · 碳水 {{ nutrition.total.carbs }} g · 脂肪 {{ nutrition.total.fat }} g · 纤维 {{ nutrition.total.fiber }} g</view>
          <view v-else class="meta">待补充营养信息：{{ missingNames }}</view>
          <view class="meta">{{ nutrition.note }}</view>
          <view class="meta">数据来源 · {{ nutrition.source }}</view>
        </template>
      </view>
      <view v-if="studioInfo && !isSnapshot" class="card nutrition-card">
        <view class="title">营养核算（每份）</view>
        <view v-if="studioInfo.nutrition && studioInfo.nutrition.kcal != null" class="copy">
          约 {{ studioInfo.nutrition.kcal }} 千卡 · 蛋白质 {{ studioInfo.nutrition.proteinGrams }} 克 · 脂肪 {{ studioInfo.nutrition.fatGrams }} 克 · 碳水 {{ studioInfo.nutrition.carbsGrams }} 克
        </view>
        <view v-else class="copy">这道菜还没有可核算的营养数据。</view>
        <view v-if="studioInfo.nutrition && studioInfo.nutrition.missing && studioInfo.nutrition.missing.length" class="meta">
          以下食材暂无营养数据，未计入上面的合计：{{ studioInfo.nutrition.missing.join('、') }}。可以编辑菜谱，换成已有参考值的常见食材名。
        </view>
        <view class="meta">来源：{{ sourceLabel }}<text v-if="studioInfo.source !== 'SYSTEM'"> · 第 {{ studioInfo.version }} 版 · {{ studioInfo.status === 'PUBLIC' ? '已公开' : '仅自己可见' }}</text></view>
        <view v-if="studioInfo.extra && studioInfo.extra.heat" class="copy">火候：{{ studioInfo.extra.heat }}</view>
        <view v-if="studioInfo.extra && studioInfo.extra.doneness" class="copy">完成判断：{{ studioInfo.extra.doneness }}</view>
        <view v-if="studioInfo.extra && studioInfo.extra.mistakes && studioInfo.extra.mistakes.length" class="copy">常见失误：{{ studioInfo.extra.mistakes.join('；') }}</view>
        <view v-if="studioInfo.extra && studioInfo.extra.substitutions && studioInfo.extra.substitutions.length" class="copy">食材替代：{{ studioInfo.extra.substitutions.join('；') }}</view>
        <view v-if="studioInfo.extra && studioInfo.extra.storage" class="copy">保存方法：{{ studioInfo.extra.storage }}</view>
        <button v-if="studioInfo.mine && studioInfo.source !== 'SYSTEM'" class="small" @click="go('recipe-studio?mode=ai&id=' + id)">编辑菜谱</button>
      </view>
      <view v-if="(studioInfo?.nutrition?.missing || []).length && studioInfo.nutrition.kcal != null && isSnapshot" class="meta">部分食材暂无营养数据，未计入合计。</view>
      <view v-if="!isSnapshot && studioInfo && !studioInfo.nutrition" class="meta">本页尚无经过份量核算的热量、三大营养素及费用；原文估值仅在下方单独展示，不计入饮食记录。</view>

      <view v-if="sourceLink" class="card">
        <view class="title">原文教程与来源</view>
        <view class="meta">来源 · {{ detail.tutorial.platform }}</view>
        <view v-if="detail.tutorial.author" class="meta">
          作者 · {{ detail.tutorial.author }}
        </view>
        <view v-if="detail.sourceNote" class="copy">{{ detail.sourceNote }}</view>
        <!-- #ifdef H5 -->
        <button class="small" @click="openTutorial">打开原教程</button>
        <!-- #endif -->
        <button class="small" @click="copyTutorial">复制教程链接</button>
      </view>
      <CreatorRecipes v-if="!isSnapshot" :dish="detail.dish" />
      <view v-if="videoLink" class="card">
        <view class="title">同名菜视频参考</view>
        <view class="copy">{{ videoTutorial.title }} · {{ videoTutorial.author }}</view>
        <view class="meta">独立视频教程，做法和用量可能与本页不同；以本页食材清单和步骤安排计划。</view>
        <!-- #ifdef H5 -->
        <button class="small" @click="openVideo">打开视频教程</button>
        <!-- #endif -->
        <button class="small" @click="copyVideo">复制视频链接</button>
      </view>
      <view v-if="detail.sourceCalories" class="card">
        <view class="title">原文热量参考</view>
        <view class="copy">{{ detail.sourceCalories }}</view>
        <view class="meta">原文估算，未核对份量和计算方法。仅供对照。</view>
      </view>
      <PlanRecipe
        :detail="detail"
        :blocked="conflict.length > 0 || allergens.length > 0"
        :initial-date="planDate"
        :initial-meal="planMeal"
      />
      <button
        v-if="authored"
        class="secondary"
        @click="go('recipe-editor?key=' + encodeURIComponent(customKey))"
      >
        编辑菜谱
      </button>
      <button v-if="!isSnapshot" class="secondary" :disabled="favoriteBusy" @click="favorite">
        {{ starred ? '取消收藏' : '收藏菜谱' }}
      </button>
      <button v-if="!isSnapshot" class="secondary" @click="askAi">让 AI 帮我分析这道菜</button>
      <view v-if="!isSnapshot" class="feedback-block">
        <view class="feedback-title">这道菜合你口味吗</view>
        <view class="feedback-options">
          <button
            v-for="option in feedbackOptions"
            :key="option.value"
            class="small feedback-option"
            :class="{ active: feedback === option.value }"
            @click="feedbackOn(option.value)"
          >
            {{ option.label }}
          </button>
        </view>
        <view class="feedback-hint">{{ feedbackHint }}</view>
      </view>
      <button class="small" @click="go('library')">打开我的菜谱</button>
    </template>
  </view>
</template>
<script setup>
import CreatorRecipes from '../components/CreatorRecipes.vue'
import { ref, computed } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import PlanRecipe from '../components/PlanRecipe.vue'
import { recipeVideoTutorial } from '../recipe-video-tutorials'
import { recipeVideoPreview } from '../recipe-video-previews'
import { recipePhoto } from '../recipe-photos'
import { tutorialGuidance } from '../recipe-tutorial-guidance'
import { readHousehold } from '../household'
import { loadFavorites, toggleFavorite as togglePlazaFavorite } from '../plaza'
import { getPlannedDetail, planNutritionFood } from '../meal-plan'
import { nutritionSummary } from '../energy'
import { rateRecipe, readRecipeFeedback } from '../progress'
import { libraryRecipe } from '../recipe-studio'
import {
  api,
  go,
  selection,
  getProfile,
  library,
  toggleFavorite as toggleLocalFavorite,
  saveCustom,
  tutorialUrl,
  toast,
} from '../kitchen'
const detail = ref(null),
  offer = ref(null),
  loading = ref(true),
  busy = ref(false),
  error = ref(''),
  starred = ref(false),
  favoriteBusy = ref(false),
  feedback = ref(''),
  swapping = ref('')
const customKey = ref(''),
  planKey = ref(''),
  planDate = ref(''),
  planMeal = ref(''),
  authored = ref(false),
  editing = ref(false),
  q = ref(null)
const pendingFlavorTips = ref([]), pendingFlavorExtras = ref([])
const studioInfo = ref(null)
const sourceLabel = computed(() => {
  const source = studioInfo.value?.source
  return { SYSTEM: '家常菜谱', AI_GENERATED: 'AI 共创菜谱', USER_CREATED: '我的原创菜谱', IMPORTED: '导入菜谱' }[source] || '家常菜谱'
})
const stock = ref({})
const selectedFrame = ref(0), videoError = ref(false)
const isSnapshot = computed(() => Boolean(planKey.value || customKey.value))
const videoPreview = computed(() =>
  !isSnapshot.value && !detail.value?.flavorTips?.length
    ? recipeVideoPreview(detail.value?.dish?.id, detail.value?.dish?.title)
    : null,
)
const videoSrc = computed(() => {
  // #ifdef H5
  return videoPreview.value?.h5Src || ''
  // #endif
  // #ifndef H5
  return ''
  // #endif
})
const guidance = computed(() => tutorialGuidance(detail.value?.dish?.id))
const safetyNote = computed(() => {
  const names = detail.value?.ingredients?.map(line => line.name).join('、') || ''
  if (/鸡胸肉|鸡肉/.test(names)) return '鸡肉中心须达到 74°C；只看表面颜色不足以判断。接触生鸡肉的刀具和案板要清洗后再处理熟食。'
  if (/鸡蛋/.test(names)) return '鸡蛋要煮至蛋白和蛋黄凝固；混合蛋料理中心达到 71°C。剩菜应在做熟后 2 小时内冷藏，再食用时充分加热。'
  return guidance.value ? '剩菜应在做熟后 2 小时内放入冰箱冷藏；再次食用时充分加热。' : ''
})
const sourceLink = computed(() => tutorialUrl(detail.value?.tutorial?.url))
const videoTutorial = computed(() =>
  !isSnapshot.value && sourceLink.value ? recipeVideoTutorial(detail.value?.dish?.id) : null,
)
const videoLink = computed(() => tutorialUrl(videoTutorial.value?.url))
const photo = computed(() => recipePhoto(detail.value?.dish?.id, detail.value?.dish?.title))
function openPhotoSource() {
  if (!photo.value) return
  // #ifdef H5
  window.open(photo.value.source, '_blank', 'noopener,noreferrer')
  // #endif
  // #ifdef MP-WEIXIN
  uni.setClipboardData({ data: photo.value.source, success: () => toast('照片来源链接已复制') })
  // #endif
}
let id, servings
const allergies = ref([])
const links = ref({})
const ingredientId = item => links.value[item.id]?.id ?? item.id
const allergens = computed(() => (detail.value?.ingredients || [])
  .filter(item => allergies.value.includes(ingredientId(item))).map(item => item.name))
const conflict = computed(() => (detail.value?.ingredients || [])
  .filter(item => q.value.avoid.includes(ingredientId(item)) && !allergies.value.includes(ingredientId(item))).map(item => item.name))
function refreshRestrictions() {
  const household = readHousehold()
  q.value = selection()
  allergies.value = getProfile().allergies
  links.value = household.customLinks || {}
  stock.value = household.stock || {}
}
function refreshStar() {
  starred.value = library().favorites.some((d) => d.dish.id === id)
}
const feedbackOptions = [
  { value: 'like', label: '喜欢这道菜' },
  { value: 'neutral', label: '感觉一般' },
  { value: 'dislike', label: '不喜欢，少推荐类似' }
]
const feedbackHint = computed(() => {
  const hit = feedbackOptions.find((option) => option.value === feedback.value)
  return hit
    ? '已记为「' + hit.label + '」，再点一次可取消。'
    : '标记会用于美食广场和 AI 推荐。'
})
function refreshFeedback() {
  try {
    feedback.value = readRecipeFeedback().find((row) => row.dishId === detail.value?.dish?.id)?.rating || ''
  } catch {
    feedback.value = ''
  }
}
function feedbackOn(value) {
  if (!detail.value) return
  try {
    const rows = rateRecipe(detail.value.dish.id, feedback.value === value ? 'clear' : value)
    feedback.value = rows.find((row) => row.dishId === detail.value.dish.id)?.rating || ''
    toast(feedback.value ? '已记录你的口味' : '已取消标记')
  } catch (e) {
    error.value = e.message
  }
}
function stockFor(ingredientId) { return Math.max(0, Number(stock.value[ingredientId]) || 0) }
async function changeServings(delta) {
  const next = (detail.value?.servings || 0) + delta
  if (isSnapshot.value || next < 1 || next > 12 || loading.value) return
  servings = next
  await load()
}
const nutritionOpen = ref(false)
const nutrition = ref(null)
const nutritionError = ref('')
const cleanReason = reason => reason.replace(/^菜谱 \d+：/, '')
const missingNames = computed(() => (nutrition.value?.missing || []).map(cleanReason).join('、'))
async function loadNutrition() {
  const snapshot = detail.value
  nutritionError.value = ''
  try {
    const result = await nutritionSummary([planNutritionFood(snapshot)])
    if (snapshot === detail.value) nutrition.value = result
  } catch {
    if (snapshot === detail.value) nutritionError.value = '营养信息暂时无法加载。'
  }
}
function toggleNutrition() {
  nutritionOpen.value = !nutritionOpen.value
  if (nutritionOpen.value && !nutrition.value) loadNutrition()
}
async function load() {
  nutritionOpen.value = false
  nutrition.value = null
  loading.value = true
  error.value = ''
  selectedFrame.value = 0
  videoError.value = false
  try {
    refreshRestrictions()
    servings = servings || q.value.servings
    studioInfo.value = null
    if (planKey.value) {
      detail.value = getPlannedDetail(planKey.value)
      if (!detail.value) throw new Error('这条饮食计划已移除。')
    } else if (customKey.value) {
      const entry = library().custom.find(
        (c) => c.key === customKey.value,
      )
      detail.value = entry?.detail ? { ...entry.detail, customRecipe: true } : null
      authored.value = Boolean(entry?.authored)
      if (!detail.value) throw new Error('本机没有找到这道自定义菜谱。')
    } else {
      detail.value = await api('/recipes/' + id + '?servings=' + servings)
      if (pendingFlavorTips.value.length) {
        detail.value = {
          ...detail.value,
          flavorTips: pendingFlavorTips.value,
          flavorExtras: pendingFlavorExtras.value,
          ingredients: [...detail.value.ingredients, ...pendingFlavorExtras.value],
          steps: [...detail.value.steps, ...pendingFlavorTips.value.map(tip => '调味调整：' + tip)],
        }
      }
    }
    refreshStar()
    if (!planKey.value && !customKey.value && Number.isInteger(id) && id > 0) {
      libraryRecipe(id).then((meta) => { studioInfo.value = meta }).catch(() => {})
    }
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
onLoad((params) => {
  id = Number(params.id)
  servings = Number(params.servings)
  customKey.value = params.key ? decodeURIComponent(params.key) : ''
  planKey.value = params.planKey ? decodeURIComponent(params.planKey) : ''
  planDate.value = params.planDate || ''
  planMeal.value = params.planMeal || ''
  try {
    const tips = JSON.parse(decodeURIComponent(params.flavorTips || '[]'))
    const extras = JSON.parse(decodeURIComponent(params.flavorExtras || '[]'))
    if (Array.isArray(tips) && tips.length <= 2 && tips.every(tip => typeof tip === 'string' && tip.length <= 150) &&
        Array.isArray(extras) && extras.length === tips.length && extras.every(line =>
          [41, 42].includes(line.id) && typeof line.name === 'string' && Number.isInteger(line.grams) &&
          line.grams > 0 && line.grams <= 120)) {
      pendingFlavorTips.value = tips
      pendingFlavorExtras.value = extras
    }
  } catch { /* 无效口味参数时仍显示基础菜谱 */ }
  load()
})
onShow(() => {
  if (customKey.value && detail.value) {
    load()
    return
  }
  try {
    refreshRestrictions()
    refreshStar()
    refreshFeedback()
    if (Number.isInteger(id) && id > 0) loadFavorites().then(refreshStar).catch(() => {})
  } catch (e) {
    detail.value = null
    error.value = e.message
  }
})
// #ifdef H5
function openTutorial() {
  window.open(sourceLink.value, '_blank', 'noopener,noreferrer')
}
function openVideo() {
  window.open(videoLink.value, '_blank', 'noopener,noreferrer')
}
// #endif
function copyTutorial() {
  uni.setClipboardData({
    data: sourceLink.value,
    fail: () => toast('复制链接失败，请重试'),
  })
}
function copyVideo() {
  uni.setClipboardData({
    data: videoLink.value,
    fail: () => toast('复制链接失败，请重试'),
  })
}
async function suggest(line) {
  if (busy.value) return
  offer.value = null
  editing.value = false
  error.value = ''
  busy.value = true
  swapping.value = line.name
  try {
    offer.value = await api('/recipes/' + id + '/substitutions', {
      sourceId: line.id,
      servings,
      avoid: q.value.avoid,
      available: q.value.ingredients,
    })
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
/**
 * 从菜谱详情进入 AI 分析：只把这道菜的信息交接给对话工作台，
 * 由用户看到输入内容后自行发送，不会自动改动计划、库存或饮食记录。
 */
function askAi() {
  const current = detail.value
  if (!current) return
  const ingredients = current.ingredients.map((item) => item.name).join('、')
  const message = '帮我分析这道菜：' + current.dish.title + '（' + current.servings + ' 人份，约 '
    + current.dish.minutes + ' 分钟，主要食材：' + ingredients + '）。'
    + '结合我当前的饮食目标、口味偏好和冰箱库存，说明它是否适合，要不要调整用量或替换食材。'
  try {
    uni.setStorageSync('sg.aiHandoff', message.slice(0, 500))
  } catch {
    toast('无法把菜谱带进 AI 对话，请手动输入菜名。')
    return
  }
  go('ai-workbench')
}

async function favorite() {
  if (favoriteBusy.value) return
  favoriteBusy.value = true
  try {
    starred.value = customKey.value || !Number.isInteger(id) || id < 1
      ? toggleLocalFavorite(detail.value)
      : await togglePlazaFavorite(id, detail.value)
    toast(starred.value ? '已加入收藏' : '已取消收藏')
  } catch (e) {
    error.value = e.message
  } finally {
    favoriteBusy.value = false
  }
}
function confirm() {
  const draft = offer.value.preview
  if (!draft.dish.title.trim() || draft.steps.some((s) => !s.trim())) {
    toast('请填写菜谱名称和每一步做法')
    return
  }
  try {
    saveCustom(draft)
    offer.value = null
    toast('已保存到我的菜谱')
  } catch (e) {
    error.value = e.message
  }
}
</script>
<style scoped>
.field {
  width: 100%;
  box-sizing: border-box;
  background: #fff6e9;
  border-radius: 10rpx;
  padding: 14rpx;
  margin: 6rpx 0 18rpx;
  height: 78rpx;
}
.instruction {
  min-height: 80rpx;
  height: auto;
}
.serving-control { display:flex; align-items:center; gap:12rpx; flex-wrap:wrap; margin:20rpx 0; color:#785d4e }
.serving-control .small { margin:0; min-width:58rpx }
.stock-note { margin-top:4rpx; font-size:22rpx; color:#785d4e }
.stock-note.short { color:#a66a43 }
.tutorial-note { margin:18rpx 0 }
.recipe-photo-wrap { margin: 18rpx 0 24rpx; overflow: hidden; border-radius: 22rpx; background: #fbf2e8 }
.recipe-photo { width: 100%; height: auto; display: block }
.photo-credit { padding: 12rpx 18rpx 0; color: #785d4e; font-size: 21rpx }
.photo-source { margin: 0 12rpx 8rpx auto; width: fit-content; padding: 0 10rpx; color: #aa5835; background: transparent; font-size: 21rpx }
.sub-title { margin-top:20rpx }
.video-preview-card { margin: 20rpx 0; overflow: hidden }
.recipe-video, .video-storyboard { display: block; width: 100%; height: 540rpx; margin-top: 16rpx; border-radius: 18rpx; background: #f2e5d5 }
.video-frame-list { display: flex; gap: 12rpx; margin-top: 18rpx }
.video-frame { flex: 1; min-width: 0; padding: 8rpx; border: 2rpx solid transparent; border-radius: 14rpx; color: #785d4e; font-size: 21rpx; text-align: center }
.video-frame.active { border-color: #785d4e; background: #fbf2e8 }
.video-frame image { display: block; width: 100%; height: 116rpx; margin-bottom: 6rpx; border-radius: 10rpx }
.feedback-block { margin: 26rpx 0 10rpx; padding: 22rpx 24rpx; border-radius: 18rpx; background: #f4f6ee }
.feedback-title { font-size: 26rpx; color: #aa5835; font-weight: 600 }
.feedback-options { display: flex; flex-wrap: wrap; gap: 12rpx; margin-top: 14rpx }
.feedback-option { margin: 0; padding: 0 22rpx; line-height: 62rpx; height: 62rpx; font-size: 24rpx; border-radius: 14rpx; background: #fff; color: #785d4e; border: 2rpx solid #f2e5d5 }
.feedback-option.active { background: #f2e5d5; border-color: #785d4e; color: #4b3a32; font-weight: 600 }
.feedback-hint { margin-top: 12rpx; font-size: 22rpx; color: #785d4e; line-height: 1.5 }
</style>
