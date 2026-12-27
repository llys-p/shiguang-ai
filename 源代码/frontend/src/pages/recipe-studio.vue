<template>
  <view class="studio">
    <view class="topbar">
      <button class="back" aria-label="返回" @click="back">‹</button>
      <view class="heading">{{ heading }}</view>
    </view>

    <!-- 我的原创菜谱 -->
    <view v-if="mode === 'list'" class="card">
      <view v-if="listLoading" class="hint">正在读取我的菜谱…</view>
      <view v-else-if="listError" class="error">{{ listError }}<button class="link" @click="loadMine">重试</button></view>
      <view v-else-if="!myList.length" class="empty">
        <view>还没有自己保存的菜谱。</view>
        <view class="empty-actions">
          <button class="primary" @click="startMode('ai')">AI 共创菜谱</button>
          <button class="ghost" @click="startMode('manual')">创建自己的菜谱</button>
        </view>
      </view>
      <view v-for="item in myList" :key="item.id" class="mine-item">
        <view class="mine-head">
          <view class="mine-title">{{ item.title }}</view>
          <text class="badge" :class="{ public: item.status === 'PUBLIC' }">{{ item.status === 'PUBLIC' ? '已公开' : '仅自己可见' }}</text>
        </view>
        <view class="mine-meta">{{ sourceLabel(item.source) }} · 第 {{ item.version }} 版 · {{ item.servings }} 人份<text v-if="item.nutrition && item.nutrition.kcal != null"> · 约 {{ item.nutrition.kcal }} 千卡/份</text></view>
        <view class="mine-actions">
          <button class="small" @click="openDetail(item.id)">查看做法</button>
          <button class="small" @click="editMine(item)">编辑</button>
          <button class="small" @click="toggleShare(item)">{{ item.status === 'PUBLIC' ? '取消公开' : '公开分享' }}</button>
          <button class="small danger" @click="removeMine(item)">删除</button>
        </view>
      </view>
    </view>

    <!-- 生成 / 导入入口 -->
    <view v-else-if="!draft" class="card">
      <view v-if="mode === 'ai'">
        <view class="label">想吃什么菜？</view>
        <input v-model="query" class="field" :maxlength="60" placeholder="例如：番茄牛腩、低脂鸡胸肉沙拉" @confirm="generate" />
        <view class="tip">AI 会结合人数、忌口、冰箱库存和厨具设计一份可编辑菜谱，营养由后端统一核算。</view>
        <button class="primary" :disabled="loading || !query.trim()" @click="generate">{{ loading ? '正在设计菜谱…' : '生成菜谱草案' }}</button>
      </view>
      <view v-else-if="mode === 'manual'">
        <view class="label">菜谱名称</view>
        <input v-model="query" class="field" :maxlength="60" placeholder="例如：妈妈的红烧肉" @confirm="generate" />
        <view class="tip">可以让 AI 根据菜名补全配方和步骤，生成后每一项都能手动修改；也可以直接手动填写。</view>
        <view class="row-buttons">
          <button class="primary" :disabled="loading || !query.trim()" @click="generate">{{ loading ? '正在补全…' : '让 AI 补全' }}</button>
          <button class="ghost" :disabled="loading" @click="startManual">直接手动填写</button>
        </view>
      </view>
      <view v-else-if="mode === 'import'">
        <view class="label">粘贴菜谱文字</view>
        <textarea v-model="importText" class="textarea" :maxlength="4000" placeholder="把菜谱名称、食材用量和做法粘贴到这里，AI 会整理成可编辑草案。" />
        <view class="row-buttons">
          <button class="ghost" :disabled="loading || importingImage" @click="pickImportImage">{{ importingImage ? '读取图片中…' : (importImage ? '已选截图，点击更换' : '上传菜谱截图') }}</button>
        </view>
        <view class="label">来源信息（可选）</view>
        <input v-model="importPlatform" class="field" :maxlength="60" placeholder="来源平台，如 小红书 / 下厨房" />
        <input v-model="importAuthor" class="field" :maxlength="60" placeholder="原作者或账号" />
        <input v-model="importUrl" class="field" :maxlength="500" placeholder="原始链接（仅作来源记录，不会自动抓取网页）" />
        <view class="tip">暂时不直接抓取网页链接；如果链接打不开或没有访问权限，请把菜谱文字粘贴到上面。图片和文字只用于整理这份草案。</view>
        <view v-if="importError" class="error">{{ importError }}</view>
        <button class="primary" :disabled="loading || (!importText.trim() && !importImage)" @click="importDraft">{{ loading ? '正在整理草案…' : '整理成可编辑草案' }}</button>
      </view>
      <view v-if="error" class="error">{{ error }}</view>
      <button class="link" @click="go('plaza')">回美食广场看看</button>
    </view>

    <!-- 可编辑草案 -->
    <view v-else class="draft">
      <RecipeVisual v-if="draft.title && draft.ingredients?.length && (draft.source === 'AI_GENERATED' || mode === 'ai')" :recipe="draft" />
      <view v-if="error" class="error">{{ error }}</view>
      <view class="card">
        <view class="label">菜谱名称</view>
        <input v-model="draft.title" class="field" :maxlength="40" placeholder="菜谱名称" />
        <view v-if="savedId" class="saved-line">已保存到我的菜谱 · 第 {{ savedVersion }} 版<text v-if="draft.status === 'PUBLIC'"> · 已公开</text></view>
        <view class="label">一句话介绍</view>
        <textarea v-model="draft.intro" class="textarea small" :maxlength="80" placeholder="这道菜的特点" />
        <view class="grid2">
          <view><view class="label">菜系</view><input v-model="draft.cuisine" class="field compact" :maxlength="20" placeholder="家常菜" /></view>
          <view><view class="label">口味</view><input v-model="draft.flavor" class="field compact" :maxlength="20" placeholder="咸鲜" /></view>
          <view><view class="label">难度</view><input v-model="draft.difficulty" class="field compact" :maxlength="10" placeholder="简单" /></view>
          <view><view class="label">人数</view><input v-model.number="draft.servings" class="field compact" type="number" placeholder="2" /></view>
          <view><view class="label">准备(分钟)</view><input v-model.number="draft.prepMinutes" class="field compact" type="number" placeholder="10" /></view>
          <view><view class="label">烹饪(分钟)</view><input v-model.number="draft.cookMinutes" class="field compact" type="number" placeholder="15" /></view>
        </view>
        <view class="label">厨具（用顿号或逗号分隔）</view>
        <input :value="(draft.tools || []).join('、')" class="field" placeholder="炒锅、汤锅" @input="setTools" />
      </view>

      <view class="card">
        <view class="section-head"><text class="section-title">食材与用量</text><text class="hint-inline">整份 {{ draft.servings }} 人份的总克数</text></view>
        <view v-for="(item, idx) in draft.ingredients" :key="idx" class="ingredient-row">
          <input v-model="item.name" class="field name" :maxlength="30" placeholder="食材名" />
          <input v-model.number="item.grams" class="field grams" type="number" placeholder="克" @blur="recalcCurrent" />
          <text class="unit">克</text>
          <button class="remove" aria-label="移除食材" @click="removeIngredient(idx)">×</button>
        </view>
        <button class="small add" @click="addIngredient">＋ 添加食材</button>
      </view>

      <view class="card nutrition-card">
        <view class="section-head"><text class="section-title">营养核算（每份）</text><text v-if="nutritionBusy" class="hint-inline">正在核算…</text></view>
        <view v-if="draft.nutrition && draft.nutrition.kcal != null" class="nutri-grid">
          <view class="nutri-item"><view class="nutri-num">{{ draft.nutrition.kcal }}</view><view class="nutri-label">千卡</view></view>
          <view class="nutri-item"><view class="nutri-num">{{ draft.nutrition.proteinGrams }}</view><view class="nutri-label">蛋白质 克</view></view>
          <view class="nutri-item"><view class="nutri-num">{{ draft.nutrition.fatGrams }}</view><view class="nutri-label">脂肪 克</view></view>
          <view class="nutri-item"><view class="nutri-num">{{ draft.nutrition.carbsGrams }}</view><view class="nutri-label">碳水 克</view></view>
        </view>
        <view v-else class="hint">还没有可核算的食材营养数据。</view>
        <view v-if="draft.nutrition && draft.nutrition.missing && draft.nutrition.missing.length" class="missing">
          <view>以下食材暂无营养数据，<text class="strong">未计入</text>上面的合计（不是 0）：{{ draft.nutrition.missing.join('、') }}。</view>
          <view class="missing-tip">可以改成目录里常见的食材名，或保留它们并留意这部分未核算。</view>
        </view>
        <view class="hint-inline">营养按后端收录的食材参考值自动计算，食材或人数变化后会自动重新核算。</view>
      </view>

      <view class="card">
        <view class="label">烹饪前准备</view>
        <textarea v-model="draft.prep" class="textarea small" :maxlength="150" placeholder="洗切、浸泡等准备" />
        <view class="section-head"><text class="section-title">烹饪步骤</text></view>
        <view v-for="(step, idx) in draft.steps" :key="idx" class="step-row">
          <text class="step-no">{{ idx + 1 }}</text>
          <textarea v-model="draft.steps[idx]" class="textarea step-input" :maxlength="300" placeholder="写清火候、时间和完成判断" />
          <button class="remove" aria-label="移除步骤" @click="removeStep(idx)">×</button>
        </view>
        <button class="small add" @click="addStep">＋ 添加步骤</button>
        <view class="grid2">
          <view><view class="label">火候</view><textarea v-model="draft.heat" class="textarea small" :maxlength="150" /></view>
          <view><view class="label">时间</view><textarea v-model="draft.timing" class="textarea small" :maxlength="150" /></view>
        </view>
        <view class="label">完成判断</view>
        <textarea v-model="draft.doneness" class="textarea small" :maxlength="150" />
      </view>

      <view class="card">
        <view class="label">常见错误和补救（一行一条）</view>
        <textarea :value="(draft.mistakes || []).join('\n')" class="textarea small" placeholder="例如：火太大容易糊锅，转小火并加一勺水" @input="setList('mistakes', $event)" />
        <view class="label">食材替代方案（一行一条）</view>
        <textarea :value="(draft.substitutions || []).join('\n')" class="textarea small" placeholder="例如：虾仁可换成鸡胸肉，用量相同" @input="setList('substitutions', $event)" />
        <view class="label">推荐搭配（一行一条）</view>
        <textarea :value="(draft.pairings || []).join('\n')" class="textarea small" placeholder="例如：配米饭和清炒青菜" @input="setList('pairings', $event)" />
        <view class="label">保存方法</view>
        <textarea v-model="draft.storage" class="textarea small" :maxlength="150" placeholder="冷藏保存时间和再加热方法" />
      </view>

      <view class="card">
        <view class="section-head"><text class="section-title">继续让 AI 调整</text></view>
        <view class="chips">
          <button v-for="chip in refineChips" :key="chip" class="chip" :disabled="refining" @click="refine(chip)">{{ chip }}</button>
        </view>
        <view class="refine-row">
          <input v-model="refineText" class="field" :maxlength="120" placeholder="例如：少放一点油、换成虾仁、做成辣味" @confirm="refine()" />
          <button class="small" :disabled="refining || !refineText.trim()" @click="refine()">{{ refining ? '调整中…' : '调整' }}</button>
        </view>
        <view class="tip">调整只改你提到的部分，其他已确认的条件保持不变；食材或人数变化后会重新核算营养。</view>
      </view>

      <view class="actions-bar">
        <button class="ghost" :disabled="saving || refining" @click="saveDraft(false)">{{ saving ? '保存中…' : '保存到我的菜谱' }}</button>
        <button class="primary" :disabled="saving || refining" @click="chooseDish">选择这道</button>
        <button class="ghost" :disabled="saving || refining" @click="viewDetail">查看做法</button>
      </view>
    </view>

    <RecipePlanPicker v-if="selectedRecipe" :recipe="selectedRecipe" @close="selectedRecipe = null" @added="planAdded" />
  </view>
</template>

<script setup>
import RecipeVisual from '../components/RecipeVisual.vue'
import { computed, ref, watch } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import RecipePlanPicker from '../components/ai-workbench/RecipePlanPicker.vue'
import { go, toast } from '../kitchen'
import { buildAiContext } from '../ai-workbench-context'
import { currentRole, roleStorageKey } from '../roles'
import { fileToBase64, pickPhoto } from '../photo-intake'
import { generateRecipe, refineRecipe, importRecipeText, recalcNutrition, saveRecipe, updateRecipe, listMyRecipes, deleteRecipe, setRecipeShare, libraryRecipe } from '../recipe-studio'

const mode = ref('ai'), query = ref(''), draft = ref(null), loading = ref(false), error = ref('')
const saving = ref(false), refining = ref(false), nutritionBusy = ref(false), savedId = ref(null), savedVersion = ref(null)
const refineText = ref(''), selectedRecipe = ref(null), prevServings = ref(2)
const importText = ref(''), importImage = ref(''), importImagePath = ref(''), importingImage = ref(false)
const importPlatform = ref(''), importAuthor = ref(''), importUrl = ref(''), importError = ref('')
const myList = ref([]), listLoading = ref(false), listError = ref('')
const refineChips = ['少放一点油', '做成辣味的', '我没有烤箱', '改成两个人吃', '尽量控制预算', '帮我改成高蛋白版本']

const heading = computed(() => mode.value === 'list' ? '我的原创菜谱'
  : mode.value === 'import' ? '外部菜谱导入' : mode.value === 'manual' ? '自定义菜谱' : 'AI 共创菜谱')

function draftKey() { try { return roleStorageKey('recipeDraft') } catch { return 'sg.recipeDraft' } }
function persistDraft() {
  try { if (draft.value) uni.setStorageSync(draftKey(), JSON.parse(JSON.stringify({ draft: draft.value, savedId: savedId.value, savedVersion: savedVersion.value }))) }
  catch { /* 本机存储失败不影响在线编辑，保存仍会提交到服务器 */ }
}
function restoreDraft() {
  try {
    const saved = uni.getStorageSync(draftKey())
    if (saved && saved.draft && saved.draft.title) {
      draft.value = saved.draft; savedId.value = saved.savedId || saved.draft.id || null; savedVersion.value = saved.savedVersion || saved.draft.version || null
      prevServings.value = Number(draft.value.servings) || 2
      return true
    }
  } catch { /* ignore */ }
  return false
}
function clearDraft() { try { uni.removeStorageSync(draftKey()) } catch { /* ignore */ } }

function startMode(next) { mode.value = next; draft.value = null; error.value = ''; query.value = '' }
function back() { if (mode.value === 'list' || !draft.value) go('plaza'); else { draft.value = null; savedId.value = null; savedVersion.value = null; error.value = '' } }
function goPlaza() { go('plaza') }

onLoad((options = {}) => {
  mode.value = ['ai', 'manual', 'import', 'list'].includes(options.mode) ? options.mode : 'ai'
  if (options.q) query.value = decodeURIComponent(options.q)
  if (mode.value === 'list') { loadMine(); return }
  if (options.id) { loadOwn(Number(options.id)); return }
  if (options.mode === 'ai' && !options.q) {
    // 从 AI 工作台带过来的草案已经在本机时直接接着改
    restoreDraft()
  }
})

onShow(() => {
  if (mode.value === 'list' && !draft.value) loadMine()
})

async function loadMine() {
  listLoading.value = true; listError.value = ''
  try { myList.value = await listMyRecipes() }
  catch (e) { listError.value = e.message || '没有读取到我的菜谱。' }
  finally { listLoading.value = false }
}

async function loadOwn(id) {
  loading.value = true; error.value = ''
  try {
    const loaded = await libraryRecipe(id)
    draft.value = loaded; savedId.value = loaded.id; savedVersion.value = loaded.version
    prevServings.value = Number(loaded.servings) || 2; mode.value = 'ai'
  } catch (e) { error.value = e.message || '没有读取到这道菜谱。' }
  finally { loading.value = false }
}

async function generate() {
  const q = query.value.trim()
  if (!q || loading.value) return
  loading.value = true; error.value = ''
  try {
    const context = buildAiContext()
    const generated = await generateRecipe(q, context.servings || 2, context)
    draft.value = generated; savedId.value = null; savedVersion.value = null
    prevServings.value = Number(generated.servings) || 2
    saveDraftKey()
    persistDraft()
  } catch (e) { error.value = e.message || '这次没有生成菜谱，请稍后重试。' }
  finally { loading.value = false }
}

function saveDraftKey() { try { uni.setStorageSync('sg.recipeDraftMeta', { at: Date.now() }) } catch { /* ignore */ } }
function startManual() {
  draft.value = { title: query.value.trim() || '', intro: '', cuisine: '', flavor: '', difficulty: '简单', prepMinutes: 10, cookMinutes: 15,
    servings: 2, tools: [], ingredients: [{ name: '', grams: null, note: '' }], prep: '', steps: ['', ''], heat: '', timing: '', doneness: '',
    mistakes: [], substitutions: [], pairings: [], storage: '', source: 'USER_CREATED', status: 'PRIVATE', nutrition: null }
  savedId.value = null; savedVersion.value = null; prevServings.value = 2; error.value = ''
}

async function pickImportImage() {
  if (importingImage.value) return
  importError.value = ''
  const path = await pickPhoto()
  if (!path) return
  importingImage.value = true
  try {
    const base64 = await fileToBase64(path)
    if (!base64) throw new Error('图片读取失败，请重试。')
    const mime = /\.png$/i.test(path) ? 'png' : 'jpeg'
    importImage.value = 'data:image/' + mime + ';base64,' + base64
    importImagePath.value = path
  } catch (e) { importError.value = e.message || '图片读取失败，请重试。' }
  finally { importingImage.value = false }
}

async function importDraft() {
  if (loading.value) return
  loading.value = true; importError.value = ''; error.value = ''
  try {
    const result = await importRecipeText({ text: importText.value.trim() || undefined, image: importImage.value || undefined,
      sourceUrl: importUrl.value.trim() || undefined, sourcePlatform: importPlatform.value.trim() || undefined,
      sourceAuthor: importAuthor.value.trim() || undefined })
    draft.value = result; savedId.value = null; savedVersion.value = null
    prevServings.value = Number(result.servings) || 2; persistDraft()
  } catch (e) { importError.value = e.message || '没有整理出菜谱草案，请检查内容后重试。' }
  finally { loading.value = false }
}

function setTools(event) {
  const value = event.detail?.value ?? event.target?.value ?? ''
  draft.value.tools = String(value).split(/[、,，;；]/).map(x => x.trim()).filter(Boolean).slice(0, 8)
  persistDraft()
}
function setList(field, event) {
  const value = event.detail?.value ?? event.target?.value ?? ''
  draft.value[field] = String(value).split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8)
  persistDraft()
}
function addIngredient() { draft.value.ingredients.push({ name: '', grams: null, note: '' }); persistDraft() }
function removeIngredient(idx) { draft.value.ingredients.splice(idx, 1); persistDraft(); recalcCurrent() }
function addStep() { if (draft.value.steps.length < 30) draft.value.steps.push(''); persistDraft() }
function removeStep(idx) { draft.value.steps.splice(idx, 1); persistDraft() }

let recalcTimer = null
function scheduleRecalc() {
  if (recalcTimer) clearTimeout(recalcTimer)
  recalcTimer = setTimeout(() => { recalcCurrent() }, 700)
}
async function recalcCurrent() {
  const current = draft.value
  if (!current || nutritionBusy.value) return
  const ingredients = (current.ingredients || []).filter(i => i && String(i.name || '').trim() && Number(i.grams) >= 1)
  if (!ingredients.length) { current.nutrition = null; persistDraft(); return }
  nutritionBusy.value = true
  try {
    const result = await recalcNutrition(ingredients.map(i => ({ name: String(i.name).trim(), grams: Math.round(Number(i.grams)), note: i.note || '' })),
      Math.max(1, Number(current.servings) || 2), Math.max(1, Number(current.servings) || 2))
    if (draft.value === current) { current.nutrition = result.nutrition; persistDraft() }
  } catch { /* 网络问题保留旧结果，保存时后端会重新核算 */ }
  finally { nutritionBusy.value = false }
}

function applyServings() {
  const current = draft.value
  if (!current) return
  const servings = Math.max(1, Math.min(12, Math.round(Number(current.servings) || 1)))
  if (servings === current.servings && servings === prevServings.value) return
  const previous = prevServings.value || servings
  recalcNutritionScale(servings, previous)
}
async function recalcNutritionScale(servings, base) {
  const current = draft.value
  if (!current) return
  nutritionBusy.value = true
  try {
    const result = await recalcNutrition((current.ingredients || []).filter(i => Number(i.grams) >= 1)
      .map(i => ({ name: String(i.name || '').trim(), grams: Math.round(Number(i.grams)), note: i.note || '' })), servings, base)
    if (draft.value !== current) return
    if (result.ingredients && result.ingredients.length === current.ingredients.filter(i => Number(i.grams) >= 1).length) {
      let cursor = 0
      current.ingredients = current.ingredients.map(item => {
        if (Number(item.grams) >= 1) { const next = result.ingredients[cursor++]; return { ...item, grams: next.grams } }
        return item
      })
    }
    current.nutrition = result.nutrition; current.servings = servings; prevServings.value = servings
    persistDraft()
  } catch { current.servings = base; toast('人数调整未完成，请重试') }
  finally { nutritionBusy.value = false }
}
onShow(() => { /* 不再自动触发，避免与输入冲突 */ })

async function refine(chip) {
  const instruction = (chip || refineText.value).trim()
  if (!instruction || refining.value || !draft.value) return
  refining.value = true; error.value = ''
  try {
    const result = await refineRecipe(draft.value, instruction, Number(draft.value.servings) || 2)
    const keepId = savedId.value || draft.value.id || null
    draft.value = { ...result, id: keepId, status: draft.value.status || 'PRIVATE', source: draft.value.source || result.source }
    savedVersion.value = draft.value.version || savedVersion.value
    prevServings.value = Number(draft.value.servings) || 2
    refineText.value = ''; persistDraft(); toast('已按你的要求调整')
  } catch (e) { error.value = e.message || '这次调整没有完成，请重试。' }
  finally { refining.value = false }
}

function cleanDraft() {
  const d = draft.value
  const cleaned = {
    ...d,
    title: String(d.title || '').trim(), intro: String(d.intro || '').trim(),
    servings: Math.max(1, Math.min(12, Math.round(Number(d.servings) || 2))),
    prepMinutes: Math.max(0, Math.min(600, Math.round(Number(d.prepMinutes) || 0))),
    cookMinutes: Math.max(0, Math.min(600, Math.round(Number(d.cookMinutes) || 0))),
    tools: (d.tools || []).map(x => String(x).trim()).filter(Boolean),
    ingredients: (d.ingredients || []).map(i => ({ name: String(i.name || '').trim(), grams: Math.round(Number(i.grams) || 0), note: i.note || '' })).filter(i => i.name && i.grams >= 1),
    steps: (d.steps || []).map(x => String(x || '').trim()).filter(Boolean),
  }
  if (!cleaned.title) throw new Error('请填写菜谱名称')
  if (!cleaned.ingredients.length) throw new Error('请至少填写一种食材和克数')
  if (!cleaned.steps.length) throw new Error('请至少填写一个烹饪步骤')
  return cleaned
}

async function saveDraft(showToast = true) {
  if (saving.value) return savedId.value
  let cleaned
  try { cleaned = cleanDraft() } catch (e) { error.value = e.message; toast(e.message); return null }
  saving.value = true; error.value = ''
  try {
    const result = savedId.value
      ? await updateRecipe(savedId.value, { ...cleaned, id: savedId.value, source: draft.value.source })
      : await saveRecipe({ ...cleaned, source: draft.value.source || 'USER_CREATED' })
    draft.value = { ...result.recipe, id: result.id, version: result.version }
    savedId.value = result.id; savedVersion.value = result.version
    prevServings.value = Number(draft.value.servings) || 2
    persistDraft()
    if (showToast) toast(result.created ? '已保存到我的菜谱' : '内容没有变化')
    return result.id
  } catch (e) { error.value = e.message || '保存没有完成，请重试。'; toast(error.value); return null }
  finally { saving.value = false }
}

async function chooseDish() {
  const id = await saveDraft(false)
  if (!id) return
  selectedRecipe.value = { id, title: draft.value.title, servings: Number(draft.value.servings) || 2 }
}
function planAdded() { selectedRecipe.value = null; toast('已加入饮食计划；可到计划页查看') }
async function viewDetail() {
  const id = await saveDraft(false)
  if (id) go('detail?id=' + id)
}
function openDetail(id) { go('detail?id=' + id) }
function editMine(item) {
  mode.value = 'ai'; draft.value = item; savedId.value = item.id; savedVersion.value = item.version
  prevServings.value = Number(item.servings) || 2
}
async function toggleShare(item) {
  try {
    const next = await setRecipeShare(item.id, item.status !== 'PUBLIC')
    item.status = next.status
    if (savedId.value === item.id && draft.value) draft.value.status = next.status
    toast(next.status === 'PUBLIC' ? '已公开分享到美食广场' : '已改为仅自己可见')
  } catch (e) { toast(e.message || '操作没有完成') }
}
async function removeMine(item) {
  const confirmed = await new Promise((resolve) => uni.showModal({
    title: '删除这道菜谱？', content: '历史饮食计划和已经记录的营养不会改变。', success: (r) => resolve(!!r.confirm), fail: () => resolve(false),
  }))
  if (!confirmed) return
  try { await deleteRecipe(item.id); myList.value = myList.value.filter(x => x.id !== item.id); toast('已删除') }
  catch (e) { toast(e.message || '删除没有完成') }
}
function sourceLabel(source) {
  return { SYSTEM: '系统菜谱', AI_GENERATED: 'AI 共创', USER_CREATED: '自己写的', IMPORTED: '外部导入' }[source] || '个人菜谱'
}
// 人数变化自动按比例重算用量；食材变化延迟重算营养
watch(() => draft.value?.servings, (next, prev) => {
  if (!draft.value || next === prev || prev == null) return
  if (Math.round(Number(next)) === Math.round(Number(prev))) return
  const target = Math.max(1, Math.min(12, Math.round(Number(next) || 2)))
  scheduleServings(target, prev)
})
let servingsTimer = null
function scheduleServings(target, previous) {
  if (servingsTimer) clearTimeout(servingsTimer)
  servingsTimer = setTimeout(() => { recalcNutritionScale(target, Math.max(1, Number(previous) || 1)) }, 500)
}
watch(() => draft.value ? JSON.stringify(draft.value.ingredients) : '', (next, prev) => {
  if (!draft.value || next === prev) return
  scheduleRecalc()
})
</script>

<style scoped>
.studio{min-height:100vh;box-sizing:border-box;padding:calc(26rpx + env(safe-area-inset-top)) 26rpx 190rpx;background:radial-gradient(circle at 92% 0,#e2efdc 0,transparent 29%),#f8f5ec;color:#243d32}
.topbar{display:flex;align-items:center;gap:10rpx;margin-bottom:18rpx}.back{flex:none;width:56rpx;height:56rpx;margin:0;padding:0;border:0;background:transparent;color:#315c44;font-size:56rpx;line-height:48rpx}.heading{font-family:Georgia,'Songti SC',serif;font-size:40rpx;font-weight:700;color:#254c38}
.card{margin:0 0 20rpx;padding:26rpx;border:1px solid #e5e2d6;border-radius:26rpx;background:#fffdf8;box-shadow:0 8rpx 25rpx rgba(61,79,55,.06)}
.label{margin:20rpx 0 10rpx;color:#334e3a;font-size:26rpx;font-weight:650}.label:first-child{margin-top:0}
.field{box-sizing:border-box;width:100%;height:78rpx;padding:0 20rpx;margin:0 0 12rpx;border:1px solid #d7ddcf;border-radius:16rpx;background:#fff;color:#254c38;font-size:28rpx}
.field.compact{height:70rpx;font-size:26rpx}.textarea{box-sizing:border-box;width:100%;min-height:170rpx;padding:16rpx 20rpx;margin:0 0 12rpx;border:1px solid #d7ddcf;border-radius:16rpx;background:#fff;color:#254c38;font-size:27rpx;line-height:1.55}
.textarea.small{min-height:110rpx}.tip{margin:4rpx 0 18rpx;color:#71806e;font-size:23rpx;line-height:1.6}.hint{color:#71806e;font-size:25rpx;line-height:1.6}.hint-inline{color:#8a9787;font-size:22rpx;line-height:1.5}
.error{margin:12rpx 0;padding:14rpx 18rpx;border-radius:14rpx;background:#fff0e9;color:#98583c;font-size:24rpx;line-height:1.55}
.primary,.ghost,.small,.link,.chip{margin:0;border-radius:16rpx;font-size:27rpx}.primary{width:100%;padding:22rpx;background:#315c44;color:#fff}.primary[disabled],.ghost[disabled],.small[disabled]{opacity:.45}
.ghost{width:100%;padding:20rpx;border:1px solid #cfdccb;background:#f3f7f0;color:#315c44}.row-buttons{display:flex;gap:12rpx;margin:10rpx 0}.row-buttons .primary,.row-buttons .ghost{flex:1;width:auto;min-width:0}
.small{display:inline-block;padding:12rpx 20rpx;border:1px solid #d7ddcf;background:#fff;color:#315c44;font-size:24rpx;line-height:1.4}.small.danger{color:#a4503a}.small.add{border-style:dashed;background:#f7faf4}
.link{margin-top:14rpx;padding:10rpx 0;background:transparent;color:#617f63;font-size:24rpx;text-align:left}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 18rpx}
.section-head{display:flex;align-items:baseline;justify-content:space-between;gap:12rpx;margin:0 0 14rpx}.section-title{color:#254c38;font-size:30rpx;font-weight:700}
.ingredient-row{display:flex;align-items:center;gap:10rpx;margin-bottom:4rpx}.ingredient-row .field{margin:0 0 10rpx}.name{flex:1;min-width:0}.grams{width:150rpx;flex:none;text-align:center}.unit{color:#7d8979;font-size:24rpx}.remove{flex:none;width:52rpx;height:52rpx;margin:0 0 10rpx;padding:0;border:0;background:transparent;color:#a8664b;font-size:40rpx;line-height:1}
.nutri-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10rpx;margin:6rpx 0 14rpx}.nutri-item{padding:16rpx 6rpx;border-radius:18rpx;background:#f0f6ec;text-align:center}.nutri-num{color:#254c38;font-size:34rpx;font-weight:700}.nutri-label{margin-top:4rpx;color:#71806e;font-size:21rpx}
.missing{margin:10rpx 0;padding:16rpx 18rpx;border-radius:16rpx;background:#fff6e6;color:#8a6035;font-size:24rpx;line-height:1.6}.strong{font-weight:700}.missing-tip{margin-top:5rpx;color:#9a7a55;font-size:22rpx}
.step-row{display:flex;align-items:flex-start;gap:10rpx;margin-bottom:6rpx}.step-no{flex:none;width:46rpx;height:46rpx;margin-top:12rpx;border-radius:50%;background:#e4f0df;color:#315c44;font-size:24rpx;line-height:46rpx;text-align:center}.step-input{flex:1;min-width:0;min-height:120rpx;margin-bottom:8rpx}.step-row .remove{margin-top:14rpx}
.chips{display:flex;flex-wrap:wrap;gap:10rpx;margin-bottom:14rpx}.chip{padding:10rpx 18rpx;border:1px solid #d9e2d4;border-radius:99rpx;background:#f3f7f0;color:#466847;font-size:23rpx;line-height:1.45}
.refine-row{display:flex;align-items:center;gap:10rpx}.refine-row .field{flex:1;min-width:0;margin:0}.refine-row .small{flex:none;height:78rpx;display:flex;align-items:center}
.actions-bar{position:fixed;z-index:10;left:0;right:0;bottom:0;display:flex;gap:12rpx;padding:16rpx 26rpx calc(18rpx + env(safe-area-inset-bottom));border-top:1px solid #e6e3d9;background:rgba(250,248,241,.97)}
.actions-bar .primary,.actions-bar .ghost{flex:1;width:auto;min-width:0;padding:20rpx 8rpx;font-size:26rpx}
.mine-item{padding:20rpx 0;border-bottom:1px solid #eee9dd}.mine-item:last-child{border-bottom:0}.mine-head{display:flex;align-items:center;justify-content:space-between;gap:12rpx}.mine-title{color:#254c38;font-size:30rpx;font-weight:700}.badge{flex:none;padding:4rpx 12rpx;border-radius:99rpx;background:#eee9dd;color:#7d6b4d;font-size:20rpx}.badge.public{background:#e0eee0;color:#3c7348}.mine-meta{margin:8rpx 0 14rpx;color:#71806e;font-size:23rpx;line-height:1.5}.mine-actions{display:flex;flex-wrap:wrap;gap:10rpx}.empty{padding:30rpx 0;text-align:center;color:#61745f;font-size:27rpx;line-height:1.7}.empty-actions{display:flex;gap:12rpx;margin-top:20rpx}.empty-actions .primary,.empty-actions .ghost{flex:1;width:auto;padding:18rpx 8rpx;font-size:25rpx}
.saved-line{margin:2rpx 0 8rpx;color:#3c7348;font-size:23rpx}
</style>