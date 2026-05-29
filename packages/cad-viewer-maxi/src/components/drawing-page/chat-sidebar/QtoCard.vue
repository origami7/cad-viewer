<template>
  <div class="qto-card" @click="emit('click')">
    <div class="qto-card__icon">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="8" y1="13" x2="16" y2="13" stroke-linecap="round"/>
        <line x1="8" y1="17" x2="16" y2="17" stroke-linecap="round"/>
      </svg>
    </div>
    <div class="qto-card__body">
      <div class="qto-card__title">{{ title }}</div>
      <div v-if="subtitle" class="qto-card__subtitle">{{ subtitle }}</div>
    </div>
    <div class="qto-card__arrow">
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
.qto-card {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  max-width: 320px;
  padding: 14px 16px;
  background-color: #f0f5ff;
  border: 1.5px solid #3761ff;
  border-radius: 10px;
  margin-top: 4px;
  cursor: pointer;
}

.qto-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background-color: #e8eeff;
  border-radius: 8px;
  color: #3761ff;
  flex-shrink: 0;
}

.qto-card__body {
  flex: 1;
  min-width: 0;
}

.qto-card__title {
  font-size: 13px;
  font-weight: 600;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.qto-card__subtitle {
  font-size: 12px;
  color: #666;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.qto-card__arrow {
  display: flex;
  align-items: center;
  color: #999;
  flex-shrink: 0;
  transition: color 0.2s, transform 0.2s;
}

.qto-card:hover .qto-card__arrow {
  color: #3761ff;
  transform: translateX(3px);
}
</style>
