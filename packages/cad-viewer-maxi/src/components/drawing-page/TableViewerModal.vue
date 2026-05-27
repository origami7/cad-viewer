<template>
  <Teleport to="body">
    <Transition name="table-modal">
      <div class="table-modal-overlay" @click.self="emit('close')">
        <div class="table-modal-box">
          <!-- Header -->
          <div class="modal-header">
            <div class="modal-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#52c41a" stroke-width="1.8">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" stroke-linecap="round" stroke-linejoin="round"/>
                <line x1="3" y1="9" x2="21" y2="9" stroke-linecap="round" stroke-linejoin="round"/>
                <line x1="3" y1="15" x2="21" y2="15" stroke-linecap="round" stroke-linejoin="round"/>
                <line x1="9" y1="3" x2="9" y2="21" stroke-linecap="round" stroke-linejoin="round"/>
                <line x1="15" y1="3" x2="15" y2="21" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              <span>{{ data.reportName }}</span>
            </div>
            <div class="modal-actions">
              <span class="modal-count">共 {{ data.total }} 条记录</span>
              <button class="modal-close-btn" @click="emit('close')">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
            </div>
          </div>

          <!-- Table -->
          <div class="modal-table-scroll">
            <table class="modal-table">
              <thead>
                <tr>
                  <th
                    v-for="col in data.columns"
                    :key="col"
                    class="modal-th"
                  >
                    {{ col }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(row, idx) in paginatedRows" :key="idx" class="modal-tr">
                  <td v-for="col in data.columns" :key="col" class="modal-td">
                    {{ formatCell(row[col]) }}
                  </td>
                </tr>
                <tr v-if="paginatedRows.length === 0">
                  <td :colspan="data.columns.length" class="modal-td modal-td--empty">
                    暂无数据
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Pagination -->
          <div class="modal-pagination">
            <span class="pagination-info">
              第 {{ (currentPage - 1) * pageSize + 1 }}–{{ Math.min(currentPage * pageSize, data.total) }} 条，共 {{ data.total }} 条
            </span>
            <div class="pagination-controls">
              <el-button size="small" :disabled="currentPage <= 1" @click="currentPage = 1">首页</el-button>
              <el-button size="small" :disabled="currentPage <= 1" @click="currentPage--">
                <el-icon><ArrowLeft /></el-icon>
              </el-button>
              <el-button
                v-for="p in visiblePages"
                :key="String(p)"
                size="small"
                :type="p === currentPage ? 'primary' : 'default'"
                :disabled="p === '...'"
                @click="p !== '...' && (currentPage = p as number)"
              >
                {{ p }}
              </el-button>
              <el-button size="small" :disabled="currentPage >= pageCount" @click="currentPage++">
                <el-icon><ArrowRight /></el-icon>
              </el-button>
              <el-button size="small" :disabled="currentPage >= pageCount" @click="currentPage = pageCount">末页</el-button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'

interface TableViewerData {
  reportName: string
  columns: string[]
  rows: Record<string, unknown>[]
  total: number
  type: 1 | 2
}

const props = defineProps<{
  data: TableViewerData
}>()

const emit = defineEmits<{
  close: []
}>()

const PAGE_SIZE_DEFAULT = 20
const pageSize = ref(PAGE_SIZE_DEFAULT)
const currentPage = ref(1)

const pageCount = computed(() => Math.max(1, Math.ceil(props.data.total / pageSize.value)))

const paginatedRows = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return props.data.rows.slice(start, start + pageSize.value)
})

const visiblePages = computed<(number | string)[]>(() => {
  const total = pageCount.value
  const cur = currentPage.value
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages: (number | string)[] = [1]
  if (cur > 3) pages.push('...')
  for (let p = Math.max(2, cur - 1); p <= Math.min(total - 1, cur + 1); p++) {
    pages.push(p)
  }
  if (cur < total - 2) pages.push('...')
  pages.push(total)
  return pages
})

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}
</script>

<style scoped>
.table-modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

.table-modal-box {
  width: 80vw;
  max-width: 1200px;
  height: 70vh;
  background: #fff;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* ── Header ─────────────────────────────────────────────────────────────── */
.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid #e8e8e8;
  flex-shrink: 0;
}

.modal-title {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.modal-title span {
  font-size: 15px;
  font-weight: 600;
  color: #1a1a1a;
}

.modal-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
}

.modal-count {
  font-size: 13px;
  color: #666;
  background: #f5f5f5;
  padding: 4px 10px;
  border-radius: 6px;
}

.modal-close-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  background: transparent;
  border: 1px solid #e8e8e8;
  border-radius: 7px;
  color: #666;
  cursor: pointer;
  transition: all 0.2s;
  padding: 0;
}

.modal-close-btn:hover {
  background: #f0f0f0;
  color: #333;
}

/* ── Table ────────────────────────────────────────────────────────────── */
.modal-table-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.modal-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.modal-th {
  position: sticky;
  top: 0;
  background: #fafafa;
  padding: 10px 12px;
  text-align: left;
  font-weight: 600;
  color: #333;
  border-bottom: 1px solid #e8e8e8;
  white-space: nowrap;
}

.modal-tr:hover {
  background: #f6f9ff;
}

.modal-td {
  padding: 9px 12px;
  border-bottom: 1px solid #f0f0f0;
  color: #333;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.modal-td--empty {
  text-align: center;
  color: #999;
  padding: 24px;
}

/* ── Pagination ─────────────────────────────────────────────────────────── */
.modal-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-top: 1px solid #e8e8e8;
  flex-shrink: 0;
  gap: 12px;
}

.pagination-info {
  font-size: 13px;
  color: #666;
  white-space: nowrap;
}

.pagination-controls {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

/* ── Transitions ─────────────────────────────────────────────────────────── */
.table-modal-enter-active,
.table-modal-leave-active {
  transition: opacity 0.2s ease;
}

.table-modal-enter-active .table-modal-box,
.table-modal-leave-active .table-modal-box {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.table-modal-enter-from,
.table-modal-leave-to {
  opacity: 0;
}

.table-modal-enter-from .table-modal-box,
.table-modal-leave-to .table-modal-box {
  transform: scale(0.96);
  opacity: 0;
}
</style>
