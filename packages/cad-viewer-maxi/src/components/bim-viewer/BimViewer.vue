<script setup lang="ts">
/**
 * BimViewer — BIM 3D 查看器页面
 *
 * 架构说明：
 * - 业务逻辑抽离至 composables/bim-viewer/
 * - API 调用抽离至 api/bim.ts
 * - 类型定义在 types/bim.ts
 */
import { onMounted, ref } from 'vue'

import JsonTree from '@/components/common/JsonTree.vue'
import { useBimPatch, useBimViewer } from '@/composables/bim-viewer'

const props = defineProps<{
  ifcUrl?: string | null
}>()

const emit = defineEmits<{
  back: []
}>()

// ── Viewer container ref ────────────────────────────────────────────────────

const containerRef = ref<HTMLDivElement>()

// ── Core viewer composable ──────────────────────────────────────────────────

const {
  loading,
  loadingProgress,
  errorMessage,
  selectedData,
  selectedLoading,
  selectedError,
  showInfoCard,
  infoCardPosition,
  infoCardData,
  categoryGroups,
  levelGroups,
  systemGroups,
  activeCategories,
  activeLevels,
  activeSystems,
  initViewer,
  reloadIFC,
  buildClassifier,
  toggleAllClasses,
} = useBimViewer({
  container: containerRef,
  ifcUrl: props.ifcUrl ?? undefined,
})

// Stats are managed internally by useBimViewer

// ── Patch management ──────────────────────────────────────────────────────

const { onJsonUpdate, onDeleteIfc, onCreateIfc, applyPendingChanges } = useBimPatch({
  onReload: reloadIFC,
})

onMounted(() => {
  void initViewer()
})
</script>

<template>
  <div class="bim-page">
    <!-- Header -->
    <div class="bim-header">
      <div class="bim-header-left">
        <el-button text @click="emit('back')">
          <el-icon style="margin-right: 4px"><Back /></el-icon>
          返回
        </el-button>
        <span class="bim-title">BIM 模型查看</span>
      </div>
      <div class="bim-header-center">
        <div v-if="loading" class="loading-indicator">
          <span>加载中.. {{ loadingProgress }}%</span>
        </div>
        <div v-if="errorMessage" class="error-message">
          {{ errorMessage }}
        </div>
      </div>
      <div class="bim-header-right">
        <el-button type="primary" size="small" @click="applyPendingChanges">
          应用修改
        </el-button>
        <el-button size="small" @click="reloadIFC">
          重新加载
        </el-button>
      </div>
    </div>

    <!-- Body -->
    <div class="bim-body">
      <!-- Left: Classifier panels -->
      <aside class="bim-left">
        <div class="panel-header">分类器</div>

        <div class="panel-section">
          <el-button size="small" type="default" @click="buildClassifier">
            构建分类
          </el-button>
          <el-button
            size="small"
            type="default"
            @click="toggleAllClasses"
            :disabled="categoryGroups.length === 0 && levelGroups.length === 0"
          >
            全选/取消
          </el-button>
        </div>

        <div class="panel-section">
          <div class="panel-label">类别</div>
          <div v-if="categoryGroups.length === 0" class="panel-empty">
            暂无类别
          </div>
          <label v-for="group in categoryGroups" :key="group" class="panel-item">
            <input v-model="activeCategories" type="checkbox" :value="group" />
            {{ group }}
          </label>
        </div>

        <div class="panel-section">
          <div class="panel-label">楼层</div>
          <div v-if="levelGroups.length === 0" class="panel-empty">
            暂无楼层
          </div>
          <label v-for="group in levelGroups" :key="group" class="panel-item">
            <input v-model="activeLevels" type="checkbox" :value="group" />
            {{ group }}
          </label>
        </div>

        <div class="panel-section">
          <div class="panel-label">系统</div>
          <div v-if="systemGroups.length === 0" class="panel-empty">
            暂无系统
          </div>
          <label v-for="group in systemGroups" :key="group" class="panel-item">
            <input v-model="activeSystems" type="checkbox" :value="group" />
            {{ group }}
          </label>
        </div>

        <!-- Selected item details -->
        <div class="panel-header" style="margin-top: 16px;">构件详情</div>
        <div v-if="selectedLoading" class="panel-empty">加载中...</div>
        <div v-else-if="selectedError" class="panel-empty" style="color: #f56c6c;">
          {{ selectedError }}
        </div>
        <div v-else-if="selectedData" class="json-tree-container">
          <JsonTree
            :data="selectedData"
            editable-root="data"
            @update="(path, val) => onJsonUpdate(path, val, selectedData)"
            @delete="(id) => onDeleteIfc(id, selectedData)"
            @create="onCreateIfc(selectedData)"
          />
        </div>
        <div v-else class="panel-empty">
          点击构件查看详情
        </div>
      </aside>

      <!-- Center: 3D Viewer -->
      <div class="bim-main">
        <div ref="containerRef" class="viewer-container">
          <!-- Floating info card -->
          <div
            v-if="showInfoCard"
            class="info-card"
            :style="{ left: infoCardPosition.x + 'px', top: infoCardPosition.y + 'px' }"
          >
            <div class="info-card-header">
              <span class="info-card-dot"></span>
              <span class="info-card-type">{{ infoCardData.type || '构件信息' }}</span>
            </div>
            <div class="info-card-body">
              <div
                v-for="field in infoCardData.fields"
                :key="field.label"
                class="info-row"
              >
                <span class="label">{{ field.label }}：</span>
                <span class="value">{{ field.value }}</span>
              </div>
              <div v-if="!infoCardData.fields.length" class="info-row">
                <span class="value">暂无数据</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bim-page {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #111111;
}

.bim-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  background: #1a1a1a;
  border-bottom: 1px solid #333;
  gap: 12px;
  flex-shrink: 0;
}

.bim-header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.bim-header-center {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  justify-content: center;
}

.bim-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.bim-title {
  font-size: 15px;
  font-weight: 600;
  color: #e0e0e0;
  white-space: nowrap;
}

.loading-indicator {
  padding: 4px 12px;
  background: #4a4a4a;
  color: #fff;
  border-radius: 4px;
  font-size: 13px;
}

.error-message {
  padding: 4px 12px;
  background: #d44;
  color: white;
  border-radius: 4px;
  font-size: 13px;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bim-body {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow: hidden;
}

.bim-left {
  width: 260px;
  min-width: 200px;
  height: 100%;
  overflow-y: auto;
  border-right: 1px solid #333;
  background: #1a1a1a;
  color: #ccc;
  padding: 12px;
  flex-shrink: 0;
}

.panel-header {
  font-weight: 600;
  font-size: 13px;
  margin-bottom: 8px;
  color: #e0e0e0;
}

.panel-section {
  margin-bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.panel-label {
  font-size: 11px;
  color: #8b949e;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.panel-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  cursor: pointer;
}

.panel-item:hover {
  color: #00d8ff;
}

.panel-empty {
  color: #6e7681;
  font-size: 12px;
  padding: 4px 0;
}

.json-tree-container {
  max-height: 400px;
  overflow-y: auto;
  background: #111;
  border-radius: 6px;
  padding: 8px;
}

.bim-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.viewer-container {
  flex: 1;
  position: relative;
  width: 100%;
  overflow: hidden;
}

.info-card {
  position: absolute;
  background: #fff;
  border: 2px solid #f78166;
  border-radius: 12px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
  min-width: 200px;
  max-width: 280px;
  z-index: 1000;
  pointer-events: none;
  overflow: hidden;
}

.info-card-header {
  background: linear-gradient(135deg, #f78166 0%, #e5673d 100%);
  color: white;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 14px;
}

.info-card-dot {
  width: 14px;
  height: 14px;
  background: #ffffff;
  border-radius: 50%;
  display: inline-block;
  box-shadow: 0 0 4px rgba(255, 255, 255, 0.5);
}

.info-card-type {
  flex: 1;
}

.info-card-body {
  padding: 12px 14px;
}

.info-row {
  display: flex;
  align-items: baseline;
  margin-bottom: 8px;
  font-size: 13px;
}

.info-row:last-child {
  margin-bottom: 0;
}

.info-row .label {
  color: #666;
  min-width: 50px;
}

.info-row .value {
  color: #333;
  font-weight: 500;
}
</style>
