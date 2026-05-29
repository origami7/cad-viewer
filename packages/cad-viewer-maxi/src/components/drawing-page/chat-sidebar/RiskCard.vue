<template>
  <div class="risk-card" @click="emit('click')">
    <div class="risk-card__icon">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="12" y1="9" x2="12" y2="13" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="12" y1="17" x2="12.01" y2="17" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
    <div class="risk-card__body">
      <div class="risk-card__title">{{ title }}</div>
      <div v-if="subtitle" class="risk-card__subtitle">{{ subtitle }}</div>
    </div>
    <div class="risk-card__arrow">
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
.risk-card {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  max-width: 320px;
  padding: 14px 16px;
  background-color: #fff2f0;
  border: 1.5px solid #ffccc7;
  border-radius: 10px;
  margin-top: 4px;
  cursor: pointer;
  transition: all 0.2s;
}

.risk-card:hover {
  border-color: #ff4d4f;
  background-color: #fff1f0;
}

.risk-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background-color: #fff1f0;
  border-radius: 8px;
  color: #ff4d4f;
  flex-shrink: 0;
}

.risk-card__body {
  flex: 1;
  min-width: 0;
}

.risk-card__title {
  font-size: 13px;
  font-weight: 600;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.risk-card__subtitle {
  font-size: 12px;
  color: #666;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.risk-card__arrow {
  display: flex;
  align-items: center;
  color: #999;
  flex-shrink: 0;
  transition: color 0.2s, transform 0.2s;
}

.risk-card:hover .risk-card__arrow {
  color: #ff4d4f;
  transform: translateX(3px);
}
</style>
