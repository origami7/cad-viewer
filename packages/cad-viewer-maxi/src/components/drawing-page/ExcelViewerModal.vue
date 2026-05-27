<template>
  <Teleport to="body">
    <Transition name="excel-modal">
      <div class="excel-modal-overlay" @click.self="emit('close')">
        <div class="excel-modal-box">
          <!-- Header -->
          <div class="modal-header">
            <div class="modal-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3761ff" stroke-width="1.8">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                <line x1="8" y1="13" x2="16" y2="13" stroke-linecap="round"/>
                <line x1="8" y1="17" x2="16" y2="17" stroke-linecap="round"/>
              </svg>
              <span>{{ title }}</span>
            </div>
            <div class="modal-actions">
              <a
                :href="excelUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="modal-download-btn"
                :download="title"
                @click.stop
              >
                <el-icon><Download /></el-icon>
                下载
              </a>
              <button class="modal-close-btn" @click="emit('close')">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
            </div>
          </div>

          <!-- Loading -->
          <div v-if="loading" class="modal-loading">
            <div class="loading-spinner" />
            <span>正在加载 Excel 文件...</span>
          </div>

          <!-- Error -->
          <div v-else-if="loadError" class="modal-error">
            <el-icon class="error-icon"><CircleClose /></el-icon>
            <p>{{ loadError }}</p>
            <el-button type="primary" size="small" @click="loadExcel">重新加载</el-button>
          </div>

          <!-- Univer container -->
          <div v-show="!loading && !loadError" ref="containerRef" class="modal-univer-container" />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Download, CircleClose } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import ExcelJS from 'exceljs'
import type { Worksheet, Column } from 'exceljs'

import '@univerjs/preset-sheets-core/lib/index.css'

import { createUniver, LocaleType, mergeLocales } from '@univerjs/presets'
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core'
import UniverPresetSheetsCoreZhCN from '@univerjs/preset-sheets-core/locales/zh-CN'
import type { FUniver, Univer } from '@univerjs/presets'

// ── Univer data model types ────────────────────────────────────────────────────

interface IUniSheet {
  id: string
  name: string
  cellData: Record<number, Record<number, IUniCellData>>
  rowData?: Record<number, { h: number }>
  columnData?: Record<number, { w: number }>
  mergeData?: Array<{ startRow: number; endRow: number; startColumn: number; endColumn: number }>
}

interface IUniCellData {
  v?: string | number | boolean | null
  s?: IUniStyleData
  f?: string
  si?: string
}

interface IUniStyleData {
  bl?: 1 | 0
  it?: 1 | 0
  ff?: string
  fs?: number
  fc?: IUniColor
  bg?: IUniColor
  ht?: 0 | 1 | 2
  vt?: 0 | 1 | 2
}

interface IUniColor {
  rgb?: string
  th?: number
}

const props = defineProps<{
  excelUrl: string
  title?: string
}>()

const emit = defineEmits<{
  close: []
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const loading = ref(true)
const loadError = ref<string | null>(null)

let univerInstance: Univer | null = null
let univerAPIInstance: FUniver | null = null

// ── Excel → Univer converters ─────────────────────────────────────────────────

function argbToRgb(argb: string): string {
  if (!argb || argb.length < 8) return '#000000'
  const hex = argb.slice(2)
  return `#${hex}`
}

function parseColor(color: ExcelJS.Color | undefined): IUniColor | undefined {
  if (!color) return undefined
  const argb: string = (color as { argb?: string }).argb ?? ''
  if (argb) return { rgb: argbToRgb(argb) }
  return undefined
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function styleToUni(style: any): IUniStyleData | undefined {
  const uni: IUniStyleData = {}

  if (style.font) {
    const f = style.font
    if (f.bold) uni.bl = 1
    if (f.italic) uni.it = 1
    if (f.name) uni.ff = f.name
    if (f.size) uni.fs = f.size
    if (f.color) uni.fc = parseColor(f.color)
  }

  if (style.fill && style.fill.type !== 'none') {
    const fill = style.fill as { type: string; fgColor?: ExcelJS.Color; patternType?: string }
    if (fill.fgColor) {
      uni.bg = parseColor(fill.fgColor)
    }
  }

  if (style.alignment) {
    const a = style.alignment as { horizontal?: string; vertical?: string }
    if (a.horizontal) uni.ht = a.horizontal === 'left' ? 1 : a.horizontal === 'right' ? 2 : 0
    if (a.vertical) uni.vt = a.vertical === 'top' ? 0 : a.vertical === 'bottom' ? 2 : 1
  }

  return Object.keys(uni).length > 0 ? uni : undefined
}

function formatDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function richTextToDisplay(richText: unknown[]): string {
  return richText.map((r) => (r as { text: string }).text).join('')
}

function formulaResultToDisplay(
  formula: string,
  result: unknown,
): string | number | boolean | null {
  if (result === null || result === undefined) return null
  if (typeof result === 'string' || typeof result === 'number' || typeof result === 'boolean') {
    return result
  }
  if (result instanceof Date) return formatDate(result)
  return formula
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function excelValueToUni(val: any): { v: IUniCellData['v']; f?: string } | null {
  if (val === null || val === undefined) return null

  if (typeof val === 'string') return { v: val.trim() || '' }
  if (typeof val === 'number') return { v: val }
  if (typeof val === 'boolean') return { v: val }
  if (val instanceof Date) return { v: formatDate(val) }

  if (typeof val === 'object') {
    if ('formula' in val && 'result' in val) {
      return {
        v: formulaResultToDisplay(String(val.formula), val.result),
        f: String(val.formula),
      }
    }
    if ('richText' in val) return { v: richTextToDisplay(val.richText as unknown[]) }
    if ('text' in val) return { v: String(val.text) }
    if ('error' in val) return { v: `#${val.error}` }
  }

  return { v: String(val) }
}

// Convert column letter(s) to 0-based index, e.g. "A"→0, "B"→1, "Z"→25, "AA"→26
function colLetterToIndex(s: string): number {
  let idx = 0
  for (let i = 0; i < s.length; i++) {
    idx = idx * 26 + (s.charCodeAt(i) - 64)
  }
  return idx - 1
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function worksheetToUniSheet(ws: Worksheet, sheetIndex: number): IUniSheet {
  const cellData: IUniSheet['cellData'] = {}
  const rowData: IUniSheet['rowData'] = {}
  const columnData: IUniSheet['columnData'] = {}
  const mergeData: IUniSheet['mergeData'] = []

  // ExcelJS ws.model.merges is a string[] like ["A1:B2", "C3:D5"]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const merges = (ws.model as any)?.merges as string[] | undefined
  if (merges) {
    for (const ref of merges) {
      const [start, end] = ref.split(':')
      if (!start || !end) continue
      const startColLetter = start.match(/[A-Za-z]+/)?.[0] ?? ''
      const startRowNum = parseInt(start.match(/\d+/)?.[0] ?? '0', 10)
      const endColLetter = end.match(/[A-Za-z]+/)?.[0] ?? ''
      const endRowNum = parseInt(end.match(/\d+/)?.[0] ?? '0', 10)

      mergeData.push({
        startRow: startRowNum - 1,
        endRow: endRowNum - 1,
        startColumn: colLetterToIndex(startColLetter),
        endColumn: colLetterToIndex(endColLetter),
      })
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ws.eachRow((row: any, rowNumber: number) => {
    const r = rowNumber - 1
    if (row.height) rowData[r] = { h: Math.round(row.height * 1.33) }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    row.eachCell((cell: any, colNumber: number) => {
      const c = colNumber - 1
      const raw = excelValueToUni(cell.value)
      if (!raw) return

      const uniCell: IUniCellData = { v: raw.v }
      if (raw.f) uniCell.f = raw.f

      const s = styleToUni(cell.style)
      if (s) uniCell.s = s

      if (!cellData[r]) cellData[r] = {}
      cellData[r][c] = uniCell
    })
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ws.eachColumnKey((col: Column, colNumber: number) => {
    if (col.width) columnData[colNumber - 1] = { w: Math.round(col.width * 8.5) }
  })

  const sheetId = `sheet-${sheetIndex}`
  const sheetName = ws.name ?? `Sheet ${sheetIndex + 1}`

  return { id: sheetId, name: sheetName, cellData, rowData, columnData, mergeData }
}

async function loadExcel() {
  if (!containerRef.value) return

  loading.value = true
  loadError.value = null

  try {
    const token = localStorage.getItem('auth_token') || ''
    const headers: Record<string, string> = {}
    if (token) headers['mtoken'] = token

    const response = await fetch(props.excelUrl, { headers })

    if (!response.ok) {
      throw new Error(`文件加载失败: ${response.status} ${response.statusText}`)
    }

    const blob = await response.blob()
    const arrayBuffer = await blob.arrayBuffer()

    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(arrayBuffer)

    const sheets: Record<string, IUniSheet> = {}
    const sheetOrder: string[] = []
    let sheetIndex = 0

    for (const ws of workbook.worksheets) {
      if (ws.state === 'hidden') continue
      const sheet = worksheetToUniSheet(ws, sheetIndex)
      sheets[sheet.id] = sheet
      sheetOrder.push(sheet.id)

      const cellCount = Object.keys(sheet.cellData).reduce(
        (acc, r) => acc + Object.keys(sheet.cellData[Number(r)]).length,
        0,
      )
      console.log(`[ExcelViewerModal] Sheet "${sheet.name}":`, {
        id: sheet.id,
        cellCount,
        mergeCount: sheet.mergeData?.length ?? 0,
      })

      sheetIndex++
    }

    console.log('[ExcelViewerModal] Excel parsed:', {
      size: blob.size,
      type: blob.type,
      sheetCount: sheetOrder.length,
    })

    // Initialize Univer (once per mount); on reload, dispose the existing workbook first
    if (!univerInstance && !univerAPIInstance) {
      const { univer, univerAPI } = createUniver({
        locale: LocaleType.ZH_CN,
        locales: {
          [LocaleType.ZH_CN]: mergeLocales(UniverPresetSheetsCoreZhCN),
        },
        presets: [
          UniverSheetsCorePreset({
            container: containerRef.value,
          }),
        ],
      })
      univerInstance = univer
      univerAPIInstance = univerAPI
    }
    else {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const currentWB = (univerAPIInstance as any).getCurrentUniverSheet?.()
      if (currentWB) currentWB.dispose()
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(univerAPIInstance as any).createUniverSheet({
      id: 'workbook-excel',
      name: props.title || '工程量清单',
      locale: LocaleType.ZH_CN,
      sheets,
      sheetOrder,
    })

    ElMessage.success(`Excel 已加载 (${sheetOrder.length} 个工作表)`)
  }
  catch (err) {
    const msg = err instanceof Error ? err.message : '加载 Excel 文件失败'
    loadError.value = msg
    console.error('[ExcelViewerModal] Error:', err)
  }
  finally {
    loading.value = false
  }
}

onMounted(() => {
  loadExcel()
})

onBeforeUnmount(() => {
  univerInstance?.dispose()
  univerAPIInstance?.dispose()
  univerInstance = null
  univerAPIInstance = null
})
</script>

<style scoped>
/* ── Overlay ────────────────────────────────────────────────────────────── */
.excel-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background-color: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.excel-modal-box {
  width: 100%;
  max-width: 1280px;
  height: 90vh;
  background-color: #ffffff;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.2);
}

/* ── Header ─────────────────────────────────────────────────────────────── */
.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  height: 56px;
  border-bottom: 1px solid #e8e8e8;
  flex-shrink: 0;
  gap: 16px;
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
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.modal-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.modal-download-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 16px;
  background-color: #3761ff;
  color: #ffffff;
  border-radius: 7px;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  transition: background-color 0.2s;
}

.modal-download-btn:hover {
  background-color: #2b4dff;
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

/* ── Loading ────────────────────────────────────────────────────────────── */
.modal-loading {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: #666;
  font-size: 14px;
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 3px solid #e8e8e8;
  border-top-color: #3761ff;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* ── Error ──────────────────────────────────────────────────────────────── */
.modal-error {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: #666;
  font-size: 14px;
}

.error-icon {
  font-size: 48px;
  color: #ff4d4f;
}

/* ── Univer container ───────────────────────────────────────────────────── */
.modal-univer-container {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.modal-univer-container :deep(.univer-workspace) {
  width: 100%;
  height: 100%;
}

/* ── Transitions ─────────────────────────────────────────────────────────── */
.excel-modal-enter-active,
.excel-modal-leave-active {
  transition: opacity 0.2s ease;
}

.excel-modal-enter-active .excel-modal-box,
.excel-modal-leave-active .excel-modal-box {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.excel-modal-enter-from,
.excel-modal-leave-to {
  opacity: 0;
}

.excel-modal-enter-from .excel-modal-box,
.excel-modal-leave-to .excel-modal-box {
  transform: scale(0.96);
  opacity: 0;
}
</style>
