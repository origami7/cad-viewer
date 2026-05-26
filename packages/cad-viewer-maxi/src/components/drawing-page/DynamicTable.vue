<template>
  <div class="dt-root">
    <!-- Toolbar: title + actions -->
    <div v-if="title || $slots.toolbar" class="dt-toolbar">
      <span v-if="title" class="dt-toolbar__title">{{ title }}</span>
      <slot name="toolbar" />
    </div>

    <!-- Filter bar -->
    <div v-if="filterableColumns.length > 0" class="dt-filter-bar">
      <template v-for="col in filterableColumns" :key="col.key">
        <!-- Text / contains filter -->
        <template v-if="col.filterType === 'text'">
          <el-input
            v-model="textFilters[col.key]"
            size="small"
            clearable
            :placeholder="`筛选 ${col.label}`"
            class="dt-filter-input"
            @clear="onTextFilterClear(col.key)"
            @keyup.enter="onTextFilterChange(col.key)"
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
        </template>

        <!-- Select filter -->
        <template v-else-if="col.filterType === 'select'">
          <el-select
            v-model="selectFilters[col.key]"
            size="small"
            clearable
            :placeholder="`筛选 ${col.label}`"
            class="dt-filter-select"
            @change="onSelectFilterChange(col.key)"
          >
            <el-option
              v-for="opt in (col.filterOptions ?? [])"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
        </template>

        <!-- Date range filter -->
        <template v-else-if="col.filterable === 'date'">
          <el-date-picker
            v-model="dateFilters[col.key]"
            type="daterange"
            size="small"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            class="dt-filter-date"
            @change="onDateFilterChange(col.key)"
          />
        </template>
      </template>

      <el-button
        v-if="hasActiveFilters"
        size="small"
        class="dt-btn-clear-filters"
        @click="onClearAllFilters"
      >
        <el-icon><Close /></el-icon>
        清空筛选
      </el-button>
    </div>

    <!-- Table wrapper (scroll container) -->
    <div class="dt-table-wrap">
      <table class="dt-table" :style="tableStyle">
        <!-- Sticky header -->
        <thead class="dt-thead">
          <tr>
            <th
              v-for="col in columns"
              :key="col.key"
              class="dt-th"
              :class="[`dt-th--align-${col.align ?? 'left'}`, {
                'dt-th--sortable': col.sortable,
                'dt-th--sorted': sortField === col.key,
                'dt-th--sorted-asc': sortField === col.key && sortOrder === 'asc',
                'dt-th--sorted-desc': sortField === col.key && sortOrder === 'desc',
                'dt-th--fixed-left': col.fixed === 'left',
                'dt-th--fixed-right': col.fixed === 'right',
              }]"
              :style="thStyle(col)"
              @click="col.sortable ? onSortClick(col.key) : undefined"
            >
              <span class="dt-th__inner">
                {{ col.label }}
                <span v-if="col.sortable" class="dt-sort-icons">
                  <el-icon
                    v-if="sortField !== col.key"
                    class="dt-sort-icon dt-sort-icon--idle"
                  >
                    <Sort />
                  </el-icon>
                  <el-icon v-else-if="sortOrder === 'asc'" class="dt-sort-icon dt-sort-icon--active">
                    <Top />
                  </el-icon>
                  <el-icon v-else class="dt-sort-icon dt-sort-icon--active">
                    <Bottom />
                  </el-icon>
                </span>
              </span>
            </th>
          </tr>
        </thead>

        <!-- Body -->
        <tbody class="dt-tbody">
          <!-- Loading skeleton rows -->
          <template v-if="loading">
            <tr v-for="n in pageSize" :key="`skeleton-${n}`" class="dt-tr dt-tr--skeleton">
              <td v-for="col in columns" :key="col.key" class="dt-td">
                <div class="dt-skeleton" :style="{ width: skeletonWidth(col) }" />
              </td>
            </tr>
          </template>

          <!-- Error state -->
          <template v-else-if="error">
            <tr>
              <td :colspan="columns.length" class="dt-td dt-td--empty">
                <div class="dt-state">
                  <el-icon class="dt-state__icon dt-state__icon--error"><WarningFilled /></el-icon>
                  <p class="dt-state__msg">{{ error }}</p>
                  <el-button size="small" type="primary" @click="onRetry">重试</el-button>
                </div>
              </td>
            </tr>
          </template>

          <!-- Empty state -->
          <template v-else-if="records.length === 0">
            <tr>
              <td :colspan="columns.length" class="dt-td dt-td--empty">
                <div class="dt-state">
                  <el-icon class="dt-state__icon"><DocumentDelete /></el-icon>
                  <p class="dt-state__msg">{{ emptyText }}</p>
                </div>
              </td>
            </tr>
          </template>

          <!-- Data rows -->
          <template v-else>
            <tr
              v-for="(row, rowIdx) in records"
              :key="rowKey(row, rowIdx)"
              class="dt-tr"
              :class="{ 'dt-tr--striped': striped, 'dt-tr--clickable': !!rowClick, 'dt-tr--hoverable': !!rowClick }"
              @click="rowClick ? rowClick(row, rowIdx) : undefined"
            >
              <td
                v-for="col in columns"
                :key="col.key"
                class="dt-td"
                :class="[`dt-td--align-${col.align ?? 'left'}`, {
                  'dt-td--fixed-left': col.fixed === 'left',
                  'dt-td--fixed-right': col.fixed === 'right',
                }]"
                :style="tdStyle(col)"
              >
                <!-- Formatted cell via v-html if format returns string with HTML -->
                <template v-if="col.format">
                  <template v-if="isHtmlFormatted(col, row)">
                    <span v-html="String(col.format!(getCellValue(row, col.key), row))" />
                  </template>
                  <template v-else>
                    {{ col.format!(getCellValue(row, col.key), row) }}
                  </template>
                </template>
                <template v-else>
                  {{ getCellValue(row, col.key) }}
                </template>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <!-- Pagination -->
    <div class="dt-pagination">
      <span class="dt-pagination__info">
        共 <strong>{{ total }}</strong> 条，第 {{ pageNum }} / {{ pageCount || 1 }} 页
      </span>

      <div class="dt-pagination__controls">
        <el-button
          size="small"
          :disabled="pageNum <= 1 || loading"
          @click="onPageChange(1)"
        >
          首页
        </el-button>
        <el-button
          size="small"
          :disabled="pageNum <= 1 || loading"
          @click="onPageChange(pageNum - 1)"
        >
          <el-icon><ArrowLeft /></el-icon>
        </el-button>

        <!-- Page number windows -->
        <el-button
          v-for="p in visiblePages"
          :key="String(p)"
          size="small"
          :type="p === pageNum ? 'primary' : 'default'"
          :disabled="loading || p === '...'"
          @click="p !== '...' ? onPageChange(p) : undefined"
        >
          {{ p }}
        </el-button>

        <el-button
          size="small"
          :disabled="pageNum >= pageCount || loading"
          @click="onPageChange(pageNum + 1)"
        >
          <el-icon><ArrowRight /></el-icon>
        </el-button>
        <el-button
          size="small"
          :disabled="pageNum >= pageCount || loading"
          @click="onPageChange(pageCount)"
        >
          末页
        </el-button>

        <!-- Page size selector -->
        <el-select
          v-model="pageSizeLocal"
          size="small"
          class="dt-pagination__size"
          :disabled="loading"
          @change="onPageSizeChange"
        >
          <el-option v-for="s in pageSizeOptions" :key="s" :label="`${s} 条/页`" :value="s" />
        </el-select>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import {
  Search,
  Sort,
  Top,
  Bottom,
  ArrowLeft,
  ArrowRight,
  Close,
  WarningFilled,
  DocumentDelete,
} from '@element-plus/icons-vue'

import { useDynamicTable } from '../../composables/drawing-page/useDynamicTable'
import type {
  DynamicTableColumn,
  DynamicTableFilter,
  UseDynamicTableOptions,
} from '../../composables/drawing-page/useDynamicTable'

// ─── Props & Emits ─────────────────────────────────────────────────────────────

export interface DynamicTableProps {
  /** Table title shown in the toolbar */
  title?: string
  /** Column definitions */
  columns: DynamicTableColumn[]
  /** API endpoint URL */
  url: string
  /** HTTP method */
  method?: 'GET' | 'POST'
  /** Rows per page. Default 20 */
  pageSize?: number
  /** Static extra params merged into every request */
  extraParams?: Record<string, unknown>
  /** Enable row striping */
  striped?: boolean
  /** Text shown in the empty state */
  emptyText?: string
  /** Called on row click */
  rowClick?: (row: Record<string, unknown>, index: number) => void
  /** Called to get a stable key for each row (default: index) */
  rowKey?: (row: Record<string, unknown>, index: number) => string | number
  /** Immediately load data on mount. Default true */
  immediate?: boolean
}

const props = withDefaults(defineProps<DynamicTableProps>(), {
  title: '',
  method: 'POST',
  pageSize: 20,
  extraParams: () => ({}),
  striped: false,
  emptyText: '暂无数据',
  rowClick: undefined,
  rowKey: (_row: Record<string, unknown>, index: number) => index,
  immediate: true,
})

const emit = defineEmits<{
  (e: 'page-change', page: number): void
  (e: 'sort-change', field: string | null, order: 'asc' | 'desc' | null): void
  (e: 'filter-change', filters: DynamicTableFilter[]): void
  (e: 'loaded', records: Record<string, unknown>[]): void
}>()

// ─── Filterable columns ───────────────────────────────────────────────────────

type FilterType = 'text' | 'select' | 'date'

interface ColumnWithFilter extends DynamicTableColumn {
  filterType: FilterType
}

const filterableColumns = computed<ColumnWithFilter[]>(() =>
  props.columns
    .filter((c) => !!c.filterable)
    .map((c) => ({
      ...c,
      filterType: typeof c.filterable === 'string' ? (c.filterable as FilterType) : 'text',
    })),
)

// ─── Filter input state (keyed by column key) ──────────────────────────────────

const textFilters = ref<Record<string, string>>({})
const selectFilters = ref<Record<string, unknown>>({})
const dateFilters = ref<Record<string, [Date, Date] | null>>({})

// ─── Page size local state (syncs with composable) ────────────────────────────

const pageSizeLocal = ref(props.pageSize)
const pageSizeOptions = [10, 20, 50, 100]

// ─── Computed extra params (merges static + filter values) ─────────────────────

const computedExtraParams = computed<Record<string, unknown>>(() => {
  const params: Record<string, unknown> = { ...props.extraParams }

  for (const [key] of Object.entries(textFilters.value)) {
    if (textFilters.value[key]) {
      params[key] = { operator: 'contains', value: textFilters.value[key] }
    }
  }
  for (const [key] of Object.entries(selectFilters.value)) {
    if (selectFilters.value[key] !== undefined && selectFilters.value[key] !== null) {
      params[key] = { operator: 'eq', value: selectFilters.value[key] }
    }
  }
  for (const [key] of Object.entries(dateFilters.value)) {
    const range = dateFilters.value[key]
    if (range) {
      params[key] = {
        operator: 'between',
        value: [(range[0] as Date).getTime(), (range[1] as Date).getTime()],
      }
    }
  }

  return params
})

// ─── Composable ────────────────────────────────────────────────────────────────

const {
  records,
  total,
  loading,
  error,
  pageNum,
  pageSize,
  pageCount,
  sortField,
  sortOrder,
  hasActiveFilters,
  setPage,
  setSort,
  clearFilters,
} = useDynamicTable({
  columns: props.columns,
  url: props.url,
  method: props.method,
  pageSize: props.pageSize,
  extraParams: computedExtraParams.value,
  immediate: props.immediate,
} as UseDynamicTableOptions)

// Sync extraParams reactively — rebuild composable dependency won't update
// so we watch computedExtraParams and manually reload
watch(
  computedExtraParams,
  () => {
    setPage(1)
  },
  { deep: true },
)

// ─── Visible page buttons ─────────────────────────────────────────────────────

const visiblePages = computed<(number | '...')[]>(() => {
  const total = pageCount.value
  const current = pageNum.value
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const pages: (number | '...')[] = [1]
  if (current > 3) pages.push('...')
  for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p++) {
    pages.push(p)
  }
  if (current < total - 2) pages.push('...')
  pages.push(total)
  return pages.filter((p) => p !== '...' || pages.lastIndexOf('...') !== pages.indexOf(p))
})

// ─── Table style ───────────────────────────────────────────────────────────────

const tableStyle = computed(() => ({
  minWidth: `${props.columns.reduce((sum, c) => sum + (typeof c.width === 'number' ? c.width : 120), 0)}px`,
}))

function thStyle(col: DynamicTableColumn): Record<string, string> {
  const style: Record<string, string> = {}
  if (col.width !== undefined) {
    style.width = typeof col.width === 'number' ? `${col.width}px` : String(col.width)
    style.minWidth = style.width
  }
  if (col.fixed === 'left') {
    style.position = 'sticky'
    style.left = '0'
    style.zIndex = '1'
  } else if (col.fixed === 'right') {
    style.position = 'sticky'
    style.right = '0'
    style.zIndex = '1'
  }
  return style
}

function tdStyle(col: DynamicTableColumn): Record<string, string> {
  const style: Record<string, string> = {}
  if (col.width !== undefined) {
    style.width = typeof col.width === 'number' ? `${col.width}px` : String(col.width)
    style.maxWidth = style.width
    style.overflow = 'hidden'
    style.textOverflow = 'ellipsis'
    style.whiteSpace = 'nowrap'
  }
  if (col.fixed === 'left') {
    style.position = 'sticky'
    style.left = '0'
    style.background = 'inherit'
  } else if (col.fixed === 'right') {
    style.position = 'sticky'
    style.right = '0'
    style.background = 'inherit'
  }
  return style
}

function skeletonWidth(col: DynamicTableColumn): string {
  if (col.width !== undefined) {
    return typeof col.width === 'number' ? `${Math.min(col.width - 16, 60)}px` : '60px'
  }
  return `${Math.floor(Math.random() * 40 + 60)}px`
}

// ─── Cell value helper ─────────────────────────────────────────────────────────

function rowKey(row: Record<string, unknown>, index: number): string | number {
  return props.rowKey(row, index)
}

function getCellValue(row: Record<string, unknown>, key: string): unknown {
  return row[key]
}

function isHtmlFormatted(col: DynamicTableColumn, row: Record<string, unknown>): boolean {
  if (!col.format) return false
  const result = col.format(getCellValue(row, col.key), row)
  return typeof result === 'string' && result.includes('<')
}

// ─── Event handlers ───────────────────────────────────────────────────────────

function onSortClick(key: string) {
  let order: 'asc' | 'desc'
  if (sortField.value === key && sortOrder.value === 'asc') {
    order = 'desc'
  } else if (sortField.value === key && sortOrder.value === 'desc') {
    setSort(key, 'asc')
    return
  } else {
    order = 'asc'
  }
  setSort(key, order)
  emit('sort-change', key, order)
}

function onPageChange(page: number) {
  if (loading.value) return
  setPage(page)
  emit('page-change', page)
}

function onPageSizeChange(size: number) {
  pageSize.value = size
  pageSizeLocal.value = size
  setPage(1)
}

function onTextFilterChange(_key: string) {
  setPage(1)
  emit('filter-change', buildActiveFilters())
}

function onTextFilterClear(key: string) {
  textFilters.value[key] = ''
  setPage(1)
  emit('filter-change', buildActiveFilters())
}

function onSelectFilterChange(_key: string) {
  setPage(1)
  emit('filter-change', buildActiveFilters())
}

function onDateFilterChange(_key: string) {
  setPage(1)
  emit('filter-change', buildActiveFilters())
}

function onClearAllFilters() {
  textFilters.value = {}
  selectFilters.value = {}
  dateFilters.value = {}
  clearFilters()
  emit('filter-change', [])
}

function onRetry() {
  setPage(pageNum.value)
}

function buildActiveFilters(): DynamicTableFilter[] {
  const filters: DynamicTableFilter[] = []

  for (const [key, val] of Object.entries(textFilters.value)) {
    if (val) {
      filters.push({ key, operator: 'contains', value: val })
    }
  }
  for (const [key, val] of Object.entries(selectFilters.value)) {
    if (val !== undefined && val !== null) {
      filters.push({ key, operator: 'eq', value: val })
    }
  }
  for (const [key, val] of Object.entries(dateFilters.value)) {
    if (val) {
      filters.push({
        key,
        operator: 'between',
        value: [(val[0] as Date).getTime(), (val[1] as Date).getTime()],
      })
    }
  }

  return filters
}

// Expose for parent (optional)
defineExpose({
  reload: () => setPage(1),
  clearFilters: onClearAllFilters,
  clearSort: () => setSort(sortField.value ?? '', sortOrder.value ?? 'asc'),
  pageNum,
  total,
})
</script>

<style scoped>
/* ─── Root ──────────────────────────────────────────────────────────────────── */

.dt-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #fff;
  font-size: 13px;
  color: #303133;
}

/* ─── Toolbar ───────────────────────────────────────────────────────────────── */

.dt-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid #f0f0f0;
  flex-shrink: 0;
}

.dt-toolbar__title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

/* ─── Filter bar ────────────────────────────────────────────────────────────── */

.dt-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: #fafafa;
  border-bottom: 1px solid #f0f0f0;
  flex-shrink: 0;
}

.dt-filter-input,
.dt-filter-select,
.dt-filter-date {
  width: 180px;
}

.dt-btn-clear-filters {
  color: #909399;
}

/* ─── Table ─────────────────────────────────────────────────────────────────── */

.dt-table-wrap {
  flex: 1;
  overflow: auto;
  position: relative;
}

.dt-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}

/* ─── Header ────────────────────────────────────────────────────────────────── */

.dt-thead {
  position: sticky;
  top: 0;
  z-index: 2;
  background: linear-gradient(to bottom, #f5f7fa, #eef1f5);
  box-shadow: 0 1px 0 #e0e0e0;
}

.dt-th {
  padding: 10px 12px;
  font-size: 12px;
  font-weight: 600;
  color: #606266;
  text-align: left;
  white-space: nowrap;
  user-select: none;
  border-bottom: 1px solid #e0e0e0;
  background-clip: padding-box;
}

.dt-th--align-left { text-align: left; }
.dt-th--align-center { text-align: center; }
.dt-th--align-right { text-align: right; }

.dt-th--sortable { cursor: pointer; }
.dt-th--sortable:hover { background: #e8ebf2; color: #3761ff; }

.dt-th--sorted { color: #3761ff; }

.dt-th__inner {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dt-sort-icons { display: inline-flex; align-items: center; }
.dt-sort-icon { font-size: 11px; }
.dt-sort-icon--idle { color: #c0c4cc; }
.dt-sort-icon--active { color: #3761ff; }

/* ─── Body ──────────────────────────────────────────────────────────────────── */

.dt-tbody { background: #fff; }

.dt-tr {
  transition: background 0.15s;
}

.dt-tr--striped:nth-child(even) { background: #fafafa; }

.dt-tr--hoverable:hover { background: #f0f4ff; cursor: default; }
.dt-tr--clickable { cursor: pointer; }
.dt-tr--clickable:hover { background: #eef2ff; }

.dt-td {
  padding: 9px 12px;
  font-size: 13px;
  color: #303133;
  border-bottom: 1px solid #f0f0f0;
  vertical-align: middle;
}

.dt-td--align-left { text-align: left; }
.dt-td--align-center { text-align: center; }
.dt-td--align-right { text-align: right; }

.dt-td--empty { text-align: center; padding: 32px 12px; }

/* ─── Skeleton ───────────────────────────────────────────────────────────────── */

.dt-tr--skeleton:hover { background: transparent; }

.dt-skeleton {
  height: 14px;
  border-radius: 4px;
  background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
  background-size: 200% 100%;
  animation: dt-skeleton-shimmer 1.5s ease-in-out infinite;
}

@keyframes dt-skeleton-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* ─── State ─────────────────────────────────────────────────────────────────── */

.dt-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 16px;
}

.dt-state__icon { font-size: 32px; color: #c0c4cc; }
.dt-state__icon--error { color: #f56c6c; }

.dt-state__msg { font-size: 13px; color: #909399; margin: 0; }

/* ─── Pagination ────────────────────────────────────────────────────────────── */

.dt-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px;
  border-top: 1px solid #f0f0f0;
  background: #fafafa;
  flex-shrink: 0;
  gap: 8px;
  flex-wrap: wrap;
}

.dt-pagination__info {
  font-size: 12px;
  color: #606266;
  white-space: nowrap;
}

.dt-pagination__controls {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.dt-pagination__size { width: 100px; }
</style>
