/**
 * Backend-driven dynamic table: types, API fetch function, and reusable composable.
 *
 * Backend contract
 * ────────────────
 * Request  POST <url>
 * Body     { pageNum, pageSize, sortField?, sortOrder?, ...filters }
 * Response { code: 200, msg: string,
 *            data: { records: Record<string,unknown>[], total: number,
 *                    size: number, current: number, pages: number } | null }
 *
 * Column schema (passed in by the consumer)
 * ──────────────────────────────────────────
 * { key, label, width?, align?, sortable?, filter?, fixed?, format?, filterOptions? }
 */

import { authToken } from '../../store'

function authHeaders(): Record<string, string> {
  const token = authToken.value || localStorage.getItem('auth_token')
  return token ? { mtoken: token } : {}
}

// ─── Column Schema ────────────────────────────────────────────────────────────

export type ColumnAlign = 'left' | 'center' | 'right'

export interface DynamicTableColumn {
  /** Unique key matching the field name in the backend record */
  key: string
  /** Display label in the header */
  label: string
  /** Column width (px or 'auto'). Default 'auto' */
  width?: number | string
  /** Text alignment. Default 'left' */
  align?: ColumnAlign
  /** Whether the backend supports sorting on this field. Default false */
  sortable?: boolean
  /** Fixed column: 'left' | 'right' | false. Default false */
  fixed?: 'left' | 'right' | false
  /** Render a filter control above the table. Default false.
   *  - true | 'text' → el-input (contains search)
   *  - 'select'     → el-select (options via filterOptions)
   *  - 'date'       → el-date-picker (range) */
  filterable?: boolean | 'text' | 'select' | 'date'
  /** Options for the 'select' filter type */
  filterOptions?: Array<{ label: string; value: unknown }>
  /**
   * Optional display transformer.
   * Receives the raw cell value and the full row record.
   * Return value is rendered as-is (supports HTML when using v-html).
   */
  format?: (value: unknown, row: Record<string, unknown>) => unknown
}

export interface DynamicTableFilter {
  key: string
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'in' | 'between'
  value: unknown
}

// ─── Pagination Meta ───────────────────────────────────────────────────────────

export interface PaginationMeta {
  total: number
  size: number
  current: number
  pages: number
}

// ─── API Request / Response ───────────────────────────────────────────────────

export interface DynamicTableRequest {
  url: string
  method?: 'GET' | 'POST'
  pageNum: number
  pageSize: number
  sortField?: string
  sortOrder?: 'asc' | 'desc'
  filters?: DynamicTableFilter[]
  /** Extra static params merged into every request body/URL */
  extraParams?: Record<string, unknown>
}

interface DynamicTableResponse {
  code: number
  msg: string
  data: {
    records: Record<string, unknown>[]
    total: number
    size: number
    current: number
    pages: number
  } | null
}

/**
 * Generic backend-driven table fetch.
 * All table state (pagination / sort / filter) is managed by this function.
 */
export async function fetchDynamicTable(
  req: DynamicTableRequest,
): Promise<{ records: Record<string, unknown>[]; pagination: PaginationMeta }> {
  const { url, method = 'POST', pageNum, pageSize, sortField, sortOrder, filters = [], extraParams = {} } = req

  // Build request body
  const body: Record<string, unknown> = {
    pageNum,
    pageSize,
    ...extraParams,
  }

  if (sortField && sortOrder) {
    body.sortField = sortField
    body.sortOrder = sortOrder
  }

  if (filters.length > 0) {
    // Flat filter map:  "fieldName": { operator, value }
    // Server decides how to apply each entry.
    for (const f of filters) {
      body[f.key] = { operator: f.operator, value: f.value }
    }
  }

  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: DynamicTableResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '获取表格数据失败')
  }

  const d = result.data!
  return {
    records: d.records,
    pagination: { total: d.total, size: d.size, current: d.current, pages: d.pages },
  }
}

// ─── Composable ───────────────────────────────────────────────────────────────

import { ref, computed, watch } from 'vue'
import type { Ref } from 'vue'

export interface UseDynamicTableOptions {
  /** Columns definition */
  columns: DynamicTableColumn[]
  /** API endpoint URL */
  url: string
  /** HTTP method. Default 'POST' */
  method?: 'GET' | 'POST'
  /** Rows per page. Default 20 */
  pageSize?: number
  /** Static extra params merged into every request */
  extraParams?: Record<string, unknown>
  /** Whether to trigger the initial load automatically. Default true */
  immediate?: boolean
}

export interface UseDynamicTableReturn {
  // Data
  records: Ref<Record<string, unknown>[]>
  total: Ref<number>
  loading: Ref<boolean>
  error: Ref<string | null>
  // Pagination
  pageNum: Ref<number>
  pageSize: Ref<number>
  currentPage: Ref<number>
  pageCount: Ref<number>
  // Sorting
  sortField: Ref<string | null>
  sortOrder: Ref<'asc' | 'desc' | null>
  // Filters
  activeFilters: Ref<DynamicTableFilter[]>
  // Actions
  reload: () => Promise<void>
  setPage: (page: number) => void
  setSort: (field: string, order: 'asc' | 'desc') => void
  addFilter: (filter: DynamicTableFilter) => void
  removeFilter: (key: string, operator?: DynamicTableFilter['operator']) => void
  clearFilters: () => void
  clearSort: () => void
  // Convenience
  hasActiveFilters: Ref<boolean>
  hasSort: Ref<boolean>
}

export function useDynamicTable(options: UseDynamicTableOptions): UseDynamicTableReturn {
  const {
    url,
    method = 'POST',
    pageSize: initialPageSize = 20,
    extraParams = {},
    immediate = true,
  } = options

  // ── Data state ─────────────────────────────────────────────────────────────
  const records = ref<Record<string, unknown>[]>([]) as Ref<Record<string, unknown>[]>
  const total = ref(0)
  const loading = ref(false)
  const error = ref<string | null>(null)

  // ── Pagination state ────────────────────────────────────────────────────────
  const pageNum = ref(1)
  const pageSize = ref(initialPageSize)
  const currentPage = computed(() => pageNum.value)
  const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)))

  // ── Sort state ─────────────────────────────────────────────────────────────
  const sortField = ref<string | null>(null)
  const sortOrder = ref<'asc' | 'desc' | null>(null)

  // ── Filter state ───────────────────────────────────────────────────────────
  const activeFilters = ref<DynamicTableFilter[]>([])

  // Convenience flags
  const hasActiveFilters = computed(() => activeFilters.value.length > 0)
  const hasSort = computed(() => sortField.value !== null)

  // ── Core fetch ──────────────────────────────────────────────────────────────
  async function load() {
    if (!url) return
    loading.value = true
    error.value = null
    try {
      const result = await fetchDynamicTable({
        url,
        method,
        pageNum: pageNum.value,
        pageSize: pageSize.value,
        sortField: sortField.value ?? undefined,
        sortOrder: sortOrder.value ?? undefined,
        filters: activeFilters.value,
        extraParams,
      })
      records.value = result.records
      total.value = result.pagination.total
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      records.value = []
      total.value = 0
    } finally {
      loading.value = false
    }
  }

  // ── Actions ─────────────────────────────────────────────────────────────────
  function setPage(page: number) {
    pageNum.value = Math.max(1, page)
    void load()
  }

  function setSort(field: string, order: 'asc' | 'desc') {
    sortField.value = field
    sortOrder.value = order
    pageNum.value = 1
    void load()
  }

  function clearSort() {
    sortField.value = null
    sortOrder.value = null
    pageNum.value = 1
    void load()
  }

  function addFilter(filter: DynamicTableFilter) {
    // Replace existing filter for the same key+operator
    const idx = activeFilters.value.findIndex(
      (f) => f.key === filter.key && f.operator === filter.operator,
    )
    if (idx >= 0) {
      activeFilters.value.splice(idx, 1, filter)
    } else {
      activeFilters.value.push(filter)
    }
    pageNum.value = 1
    void load()
  }

  function removeFilter(key: string, operator?: DynamicTableFilter['operator']) {
    if (operator !== undefined) {
      activeFilters.value = activeFilters.value.filter(
        (f) => !(f.key === key && f.operator === operator),
      )
    } else {
      activeFilters.value = activeFilters.value.filter((f) => f.key !== key)
    }
    pageNum.value = 1
    void load()
  }

  function clearFilters() {
    activeFilters.value = []
    pageNum.value = 1
    void load()
  }

  const reload = load

  // ── Immediate load ─────────────────────────────────────────────────────────
  if (immediate) {
    void load()
  }

  // ── Auto-reload when extraParams change ────────────────────────────────────
  watch(
    () => extraParams,
    () => {
      pageNum.value = 1
      void load()
    },
    { deep: true },
  )

  return {
    records,
    total,
    loading,
    error,
    pageNum,
    pageSize,
    currentPage,
    pageCount,
    sortField,
    sortOrder,
    activeFilters,
    reload,
    setPage,
    setSort,
    addFilter,
    removeFilter,
    clearFilters,
    clearSort,
    hasActiveFilters,
    hasSort,
  }
}
