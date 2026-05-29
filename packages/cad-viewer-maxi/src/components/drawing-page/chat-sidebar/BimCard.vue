<template>
  <div class="bim-card" @click="emit('click')">
    <div class="bim-card__icon">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="3.27,6.96 12,12.01 20.73,6.96" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="12" y1="22.08" x2="12" y2="12" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
    <div class="bim-card__body">
      <div class="bim-card__title">{{ title }}</div>
      <div v-if="subtitle" class="bim-card__subtitle">{{ subtitle }}</div>
    </div>
    <div class="bim-card__arrow">
      <el-icon><ArrowRight /></el-icon>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowRight } from '@element-plus/icons-vue'

defineProps<{
  title: string
  subtitle?: string
}>()

const emit = defineEmits<{ click: [] }>()
</script>

<style scoped>
.bim-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  margin-top: 12px;
  background: #fff8f0;
  border: 1px solid #ffe0b2;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s;
}

.bim-card:hover {
  border-color: #ff7c00;
  background: #fff3e0;
}

.bim-card__icon {
  color: #ff7c00;
  flex-shrink: 0;
  display: flex;
}

.bim-card__body {
  flex: 1;
  min-width: 0;
}

.bim-card__title {
  font-size: 13px;
  font-weight: 600;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bim-card__subtitle {
  font-size: 12px;
  color: #666;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bim-card__arrow {
  display: flex;
  align-items: center;
  color: #999;
  flex-shrink: 0;
  transition: color 0.2s, transform 0.2s;
}

.bim-card:hover .bim-card__arrow {
  color: #ff7c00;
  transform: translateX(3px);
}
</style>
