<template>
  <div class="bim-card">
    <div class="bim-card__icon">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M2 20h20" stroke-linecap="round"/>
        <path d="M4 20V8l8-5 8 5v12" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M9 20v-8h6v8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
    <div class="bim-card__body">
      <div class="bim-card__title">{{ title }}</div>
      <div v-if="subtitle" class="bim-card__subtitle">{{ subtitle }}</div>
    </div>
    <div class="bim-card__actions">
      <el-button
        v-if="bimUrl"
        size="small"
        type="primary"
        @click.stop="emit('view-model', bimUrl)"
      >
        查看模型
      </el-button>
      <el-button
        v-if="bimReportUrl"
        size="small"
        @click.stop="emit('view-report', bimReportUrl)"
      >
        查看报告
      </el-button>
      <el-icon v-if="!bimUrl && !bimReportUrl" class="bim-card__loading"><Loading /></el-icon>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Loading } from '@element-plus/icons-vue'

defineProps<{
  title: string
  subtitle?: string
  bimUrl: string | null
  bimReportUrl: string | null
}>()

const emit = defineEmits<{
  'view-model': [url: string]
  'view-report': [url: string]
}>()
</script>

<style scoped>
.bim-card {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  max-width: 360px;
  padding: 14px 16px;
  background-color: #f0fdf4;
  border: 1.5px solid #52c41a;
  border-radius: 10px;
  margin-top: 4px;
}

.bim-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background-color: #d9f7be;
  border-radius: 8px;
  color: #52c41a;
  flex-shrink: 0;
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

.bim-card__actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.bim-card__loading {
  color: #52c41a;
  font-size: 16px;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
