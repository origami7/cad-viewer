<template>
  <div class="table-card" @click="emit('click')">
    <div class="table-card__icon">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="3" y1="9" x2="21" y2="9" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="3" y1="15" x2="21" y2="15" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="9" y1="3" x2="9" y2="21" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="15" y1="3" x2="15" y2="21" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
    <div class="table-card__body">
      <div class="table-card__title">{{ reportName }}</div>
      <div class="table-card__subtitle">共 {{ total }} 条记录</div>
    </div>
    <div class="table-card__arrow">
      <el-icon><ArrowRight /></el-icon>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowRight } from '@element-plus/icons-vue'

defineProps<{
  reportName: string
  total: number
}>()

const emit = defineEmits<{ click: [] }>()
</script>

<style scoped>
.table-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid #e8e8e8;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s;
}

.table-card:hover {
  border-color: #52c41a;
  background: #f6ffed;
}

.table-card__icon {
  color: #52c41a;
  flex-shrink: 0;
  display: flex;
}

.table-card__body {
  flex: 1;
  min-width: 0;
}

.table-card__title {
  font-size: 13px;
  font-weight: 600;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.table-card__subtitle {
  font-size: 12px;
  color: #666;
  margin-top: 2px;
}

.table-card__arrow {
  display: flex;
  align-items: center;
  color: #999;
  flex-shrink: 0;
  transition: color 0.2s, transform 0.2s;
}

.table-card:hover .table-card__arrow {
  color: #52c41a;
  transform: translateX(3px);
}
</style>
