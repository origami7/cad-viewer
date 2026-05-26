<template>
  <div class="features-section">
    <el-row :gutter="24">
      <el-col v-for="(card, index) in cards" :key="index" :span="8">
        <div
          class="feature-card"
          @click="handleCardClick(card, index)"
        >
          <div
            class="feature-icon"
            :style="{
              backgroundColor: card.iconBgColor,
              color: card.iconColor,
            }"
          >
            <el-icon :size="28">
              <component :is="resolveIcon(card.iconName)" />
            </el-icon>
          </div>
          <h3 class="feature-title">{{ card.title }}</h3>
          <p class="feature-desc">{{ card.description }}</p>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import {
  Connection,
  DataLine,
  Edit,
  Document,
  Money,
  School,
} from '@element-plus/icons-vue'
import type { FeatureCard } from '@/types/front-page'

const ICON_MAP: Record<string, unknown> = {
  Connection,
  DataLine,
  Edit,
  Document,
  Money,
  School,
}

function resolveIcon(name: string) {
  return ICON_MAP[name] ?? Connection
}

const emit = defineEmits<{
  'card-click': [card: FeatureCard, index: number]
}>()

// NOTE: cards is auto-exposed to template via defineProps (no assignment needed)
withDefaults(defineProps<{
  cards: FeatureCard[]
}>(), {
  cards: () => [],
})

function handleCardClick(card: FeatureCard, index: number) {
  emit('card-click', card, index)
}
</script>

<style scoped>
.features-section {
  width: 100%;
}

.feature-card {
  background-color: #ffffff;
  border-radius: 16px;
  padding: 28px 24px;
  transition: all 0.3s ease;
  cursor: pointer;
}

.feature-card:hover {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
  transform: translateY(-4px);
}

.feature-icon {
  width: 56px;
  height: 56px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 16px;
}

.feature-title {
  font-size: 18px;
  font-weight: 600;
  color: #1a1a1a;
  margin: 0 0 8px 0;
}

.feature-desc {
  font-size: 14px;
  color: #888;
  margin: 0;
  line-height: 1.6;
}
</style>
