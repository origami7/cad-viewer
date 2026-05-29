<template>
  <div class="quick-actions-capsules">
    <button class="capsule-btn" :disabled="!allStepsCompleted" @click="emit('ai-fix')">
      <span>AI识别修改提示</span>
      <el-icon><ArrowRight /></el-icon>
    </button>
    <button
      class="capsule-btn"
      :disabled="!allStepsCompleted || generatingBill"
      @click="emit('export-bill')"
    >
      <span>{{ generatingBill ? '正在生成工程量清单...' : '生成工程量清单' }}</span>
      <el-icon v-if="!generatingBill"><ArrowRight /></el-icon>
      <el-icon v-else class="is-loading"><Loading /></el-icon>
    </button>
    <button
      class="capsule-btn capsule-btn--bim"
      :disabled="!allStepsCompleted || generatingBim"
      @click="emit('export-bim')"
    >
      <span>{{ generatingBim ? '正在生成BIM模型...' : '生成BIM模型' }}</span>
      <el-icon v-if="!generatingBim"><ArrowRight /></el-icon>
      <el-icon v-else class="is-loading"><Loading /></el-icon>
    </button>
    <button
      class="capsule-btn capsule-btn--ifc"
      :disabled="!allStepsCompleted"
      @click="emit('open-ifc-viewer')"
    >
      <span>三维模型查看</span>
      <el-icon><ArrowRight /></el-icon>
    </button>
  </div>
</template>

<script setup lang="ts">
import { ArrowRight, Loading } from '@element-plus/icons-vue'

defineProps<{
  allStepsCompleted: boolean
  generatingBill: boolean
  generatingBim: boolean
}>()

const emit = defineEmits<{
  'ai-fix': []
  'export-bill': []
  'export-bim': []
  'open-ifc-viewer': []
}>()
</script>

<style scoped>
.quick-actions-capsules {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.capsule-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 14px;
  background: #ffffff;
  border: 1px solid #d9e4ff;
  border-radius: 100px;
  font-size: 13px;
  color: #333;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s, color 0.2s, box-shadow 0.2s;
  flex-shrink: 0;
}

.capsule-btn:hover:not(:disabled) {
  background: #3761ff;
  border-color: #3761ff;
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(55, 97, 255, 0.25);
}

.capsule-btn:hover:not(:disabled) .el-icon {
  transform: translateX(2px);
}

.capsule-btn .el-icon {
  font-size: 13px;
  transition: transform 0.2s;
  flex-shrink: 0;
}

.capsule-btn:disabled {
  background: #f5f5f5;
  border-color: #e0e0e0;
  color: #aaa;
  cursor: not-allowed;
  box-shadow: none;
}

.capsule-btn:disabled:hover {
  background: #f5f5f5;
  border-color: #e0e0e0;
  color: #aaa;
}

/* ── IFC 三维查看胶囊 ────────────────────────────────────────────── */
.capsule-btn--ifc {
  border-color: #d9f7bf;
}

.capsule-btn--ifc:hover:not(:disabled) {
  background: #52c41a;
  border-color: #52c41a;
  box-shadow: 0 2px 8px rgba(82, 196, 26, 0.3);
}
</style>
