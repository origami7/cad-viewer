<template>
  <div class="progress-overview">
    <div class="overview-header">
      <span class="overview-title">计量进程</span>
      <span class="overview-title">预计耗时</span>
      <span class="overview-title">进度</span>
    </div>
    <div
      v-for="row in rows"
      :key="row.id"
      class="overview-row"
      :class="{
        'overview-row--active': row.status === 'running',
        'overview-row--done':   row.status === 'completed',
      }"
    >
      <!-- 计量进程 -->
      <div class="overview-cell overview-cell--name">
        <span v-if="row.status === 'completed'" class="cell-check">
          <el-icon><CircleCheck /></el-icon>
        </span>
        <span v-else-if="row.status === 'running'" class="cell-loading">
          <el-icon class="is-loading"><Loading /></el-icon>
        </span>
        <span class="cell-name">{{ row.name }}</span>
      </div>

      <!-- 预计完成时间 -->
      <div class="overview-cell overview-cell--eta">
        <template v-if="row.status === 'completed'">已完成</template>
        <template v-else-if="row.status === 'running'">
          {{ row.percentage < 100
            ? `预计 ${Math.ceil((100 - row.percentage) / 100 * row.estimatedDuration)}s`
            : '即将完成' }}
        </template>
        <template v-else>—</template>
      </div>

      <!-- 进度条 -->
      <div class="overview-cell overview-cell--progress">
        <el-progress
          :percentage="row.percentage"
          :stroke-width="5"
          :show-text="false"
          :color="
            row.status === 'completed'
              ? '#52c41a'
              : row.status === 'running'
                ? '#3761ff'
                : '#e8e8e8'
          "
          class="row-progress"
        />
        <span class="row-pct">{{ row.percentage }}%</span>
      </div>
    </div>

    <!-- 总体进度摘要行 -->
    <div class="overview-footer">
      <span class="footer-label">总体进度</span>
      <span class="footer-value footer-eta">预计剩余 {{ etaDisplay }}</span>
      <el-progress
        :percentage="overallPercentage"
        :stroke-width="6"
        :show-text="false"
        :color="overallPercentage === 100 ? '#52c41a' : '#3761ff'"
        class="footer-progress"
      />
      <span class="footer-value footer-pct">{{ overallPercentage }}%</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CircleCheck, Loading } from '@element-plus/icons-vue'
import type { CalculationStep } from '@/types/chat-sidebar'

const props = defineProps<{
  rows: CalculationStep[]
  overallPercentage: number
  etaDisplay: string
}>()
</script>

<style scoped>
.progress-overview {
  width: 100%;
  border: 1px solid #e8e8e8;
  border-radius: 10px;
  overflow: hidden;
  margin-top: 4px;
}
.overview-header {
  display: grid;
  grid-template-columns: 95px 95px 1fr;
  gap: 4px;
  padding: 6px 8px;
  background: linear-gradient(135deg, #e8f1ff 0%, #dbeafe 100%);
  border-bottom: 1px solid #d0e4ff;
}
.overview-title {
  font-size: 12px;
  font-weight: 600;
  color: #3761ff;
  letter-spacing: 0.3px;
}
.overview-row {
  display: grid;
  grid-template-columns: 95px 95px 1fr;
  gap: 4px;
  align-items: center;
  padding: 6px 8px;
  border-bottom: 1px solid #f0f0f0;
  transition: background 0.2s;
  overflow: hidden;
}
.overview-row:last-of-type { border-bottom: none; }
.overview-row--active { background: #f0f5ff; }
.overview-row--done .cell-name { color: #52c41a; }

.overview-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #333;
}
.overview-cell--name { gap: 6px; font-weight: 500; }

.cell-check .el-icon { color: #52c41a; font-size: 16px; }
.cell-loading .el-icon { font-size: 16px; color: #3761ff; }

.cell-name {
  font-size: 12px;
  color: #333;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.overview-cell--eta {
  font-size: 11px;
  color: #666;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: center;
}
.overview-cell--progress { gap: 8px; }
.row-progress { flex: 1; }
.row-pct {
  font-size: 11px;
  font-weight: 600;
  color: #3761ff;
  width: 32px;
  text-align: right;
  flex-shrink: 0;
}
.overview-row--done .row-pct { color: #52c41a; }

.overview-footer {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: #fafafa;
  border-top: 1px solid #e8e8e8;
}
.footer-label {
  font-size: 12px;
  font-weight: 600;
  color: #333;
  white-space: nowrap;
}
.footer-eta {
  font-size: 12px;
  color: #999;
  white-space: nowrap;
  min-width: 90px;
}
.footer-progress { flex: 1; }
.footer-pct {
  font-size: 13px;
  font-weight: 700;
  color: #3761ff;
  width: 40px;
  text-align: right;
  flex-shrink: 0;
}
</style>
