<template>
  <nav class="sg-rail" aria-label="食光 AI 主导航">
    <div class="sg-brand"><span class="sg-brand-mark" aria-hidden="true"><i></i><b></b></span><div><strong>食光 AI</strong><span>饮食工作台</span></div></div>
    <div class="sg-rail-label">工作区</div>
    <a v-for="item in items" :key="item.id" class="sg-nav-link" :class="{ 'is-here': owner === item.id }"
       :href="linkTo(item.id)" :aria-current="owner === item.id ? 'page' : undefined" @click="open($event, item.id)">
      <img alt="" :src="icon(item)" /><span>{{ item.label }}</span>
    </a>
    <div class="sg-rail-label sg-ai-group">助手</div>
    <a class="sg-nav-link sg-ai-link" :class="{ 'is-here': owner === 'ai-workbench' }" :href="linkTo('ai-workbench')"
       :aria-current="owner === 'ai-workbench' ? 'page' : undefined" @click="open($event, 'ai-workbench')">
       <img alt="" :src="icon({ id:'ai-workbench', icon:'ai' })" /><span>AI 智能推荐</span>
    </a>
  </nav>
</template>

<script>
import './desktop-workspace.css'
import { go } from '../kitchen.js'

const items = [
  { id: 'home', label: '今日', icon: 'today' },
  { id: 'plan', label: '饮食计划', icon: 'plan' },
  { id: 'plaza', label: '美食广场', icon: 'recipe' },
  { id: 'pantry', label: '我的冰箱', icon: 'fridge' },
  { id: 'personal', label: '我的', icon: 'personal' }
]
const parents = {
  'creator-cookbook':'plaza', lesson:'plaza', 'lesson-import':'plaza', detail:'plaza',
  'recipe-editor':'personal', 'recipe-studio':'personal', library:'personal', profile:'personal',
  roles:'personal', settings:'personal', 'api-settings':'personal', 'ai-memory':'personal', goal:'personal',
  dashboard:'home', trends:'home', record:'home', banquet:'plan',
  select:'ai-workbench', results:'ai-workbench', 'ai-meal':'ai-workbench', 'recommendation-preferences':'ai-workbench'
}
export default {
  data: () => ({ items }),
  computed: {
    page() { return (this.$route?.path || '/pages/home').split('/').filter(Boolean).pop() || 'home' },
    owner() { return parents[this.page] || this.page || 'home' }
  },
  methods: {
    linkTo(id) { return '#/pages/' + id },
    icon(item) { return './static/tab-icons/' + item.icon + (this.owner === item.id ? '-selected' : '-normal') + '.png' },
    open(event, id) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return
      event.preventDefault()
      if (this.page !== id) go(id)
    }
  }
}
</script>
