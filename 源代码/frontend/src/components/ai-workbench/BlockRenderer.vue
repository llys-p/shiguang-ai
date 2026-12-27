<template>
  <view class="blocks"><template v-for="(block, index) in blocks" :key="index">
    <view v-if="block.type === 'text'" class="text-block">{{ block.content }}</view>
    <ReasoningSummary v-else-if="block.type === 'reasoning_summary'" :block="block" />
    <ProfileSnapshot v-else-if="block.type === 'profile_snapshot'" :block="block" />
    <NutritionSummaryBlock v-else-if="block.type === 'nutrition_summary' && block.data?.groupTotals" :block="block" />
    <NutritionSummary v-else-if="block.type === 'nutrition_summary'" :block="block" />
    <RecipeRecommendations v-else-if="block.type === 'recipe_recommendation'" :block="block" @select="emit('recipe-select', $event)" />
    <RecipeRecommendations v-else-if="block.type === 'single_recipe'" :block="block" @select="emit('recipe-select', $event)" />
    <RecipeCollection v-else-if="block.type === 'meal_combo' || block.type === 'recipe_comparison'" :block="block" @select="emit('recipe-select', $event)" @select-all="emit('recipe-combo-select', $event)" />
    <MealPlanPreview v-else-if="block.type === 'meal_plan_preview' || block.type === 'meal_plan'" :block="block" />
    <ShoppingList v-else-if="block.type === 'shopping_list'" :block="block" />
    <InventoryPreview v-else-if="block.type === 'inventory_preview'" :block="block" />
    <PreferencePreview v-else-if="block.type === 'preference_preview'" :block="block" />
    <GoalPreview v-else-if="block.type === 'goal_preview'" :block="block" />
    <ActionConfirmation v-else-if="block.type === 'action_confirmation'" :block="block" @confirm="emit('confirm', $event)" @cancel="emit('cancel', $event)" />
    <EnergyCalibrationSummary v-else-if="block.type === 'energy_calibration_summary'" :block="block" />
    <ToolActivity v-else-if="block.type === 'tool_activity'" :block="block" />
    <FridgeInventoryBlock v-else-if="block.type === 'fridge_inventory'" :block="block" />
    <MemoryUpdate v-else-if="block.type === 'memory_update'" :block="block" />
    <KitchenReadingLinks v-else-if="block.type === 'cookbook_reading'" :items="block.refs" :title="block.title" />
    <RecipeDraftCard v-else-if="block.type === 'recipe_draft'" :draft="block.draft" @open="(draft, action) => emit('recipe-draft-open', draft, action)" @select="draft => emit('recipe-draft-select', draft)" />
    <view v-else-if="block.type === 'suggestion'" class="suggestion">{{ block.content }}</view>
    <UnsupportedBlock v-else class="unknown" />
  </template></view>
</template>
<script setup>
import { computed } from 'vue'
import ReasoningSummary from './ReasoningSummary.vue'
import ProfileSnapshot from './ProfileSnapshot.vue'
import NutritionSummary from './NutritionSummary.vue'
import RecipeRecommendations from './RecipeRecommendations.vue'
import RecipeCollection from './RecipeCollection.vue'
import MealPlanPreview from './MealPlanPreview.vue'
import ShoppingList from './ShoppingList.vue'
import InventoryPreview from './InventoryPreview.vue'
import PreferencePreview from './PreferencePreview.vue'
import GoalPreview from './GoalPreview.vue'
import ActionConfirmation from './ActionConfirmation.vue'
import EnergyCalibrationSummary from './EnergyCalibrationSummary.vue'
import ToolActivity from './ToolActivity.vue'
import FridgeInventoryBlock from './FridgeInventoryBlock.vue'
import NutritionSummaryBlock from './NutritionSummaryBlock.vue'
import MemoryUpdate from './MemoryUpdate.vue'
import RecipeDraftCard from './RecipeDraftCard.vue'
import KitchenReadingLinks from './KitchenReadingLinks.vue'
import UnsupportedBlock from './UnsupportedBlock.vue'
const props = defineProps({ blocks: { type: Array, default: () => [] } }); const emit = defineEmits(['confirm', 'cancel', 'recipe-select', 'recipe-combo-select', 'recipe-draft-open', 'recipe-draft-select'])
const allowed = new Set(['cookbook_reading', 'text', 'reasoning_summary', 'profile_snapshot', 'recipe_recommendation', 'single_recipe', 'meal_combo', 'recipe_comparison', 'recipe_draft', 'nutrition_progress', 'nutrition_summary', 'meal_plan', 'meal_plan_preview', 'shopping_list', 'inventory_preview', 'preference_preview', 'goal_preview', 'weekly_report', 'action_confirmation', 'energy_calibration_summary', 'suggestion', 'tool_activity', 'fridge_inventory', 'memory_update'])
const blocks = computed(() => props.blocks.filter(b => b && typeof b === 'object' && b.type !== 'recipe_discovery')
  .map(b => allowed.has(b.type) ? b : { type: 'unsupported' }))
</script>
<style scoped>.text-block{white-space:pre-wrap;color:#4b3a32;font-size:28rpx;line-height:1.76}.suggestion{margin:16rpx 0;padding:18rpx 20rpx;border-left:6rpx solid #dcc7b3;border-radius:0 16rpx 16rpx 0;background:#fbf2e8;color:#785d4e;font-size:27rpx;line-height:1.65}</style>
