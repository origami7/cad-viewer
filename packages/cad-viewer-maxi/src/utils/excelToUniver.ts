import type ExcelJS from 'exceljs'
import type { Worksheet } from 'exceljs'

// ── Univer data model types ────────────────────────────────────────────────────

export interface IUniSheet {
  id: string
  name: string
  cellData: Record<number, Record<number, IUniCellData>>
  rowData?: Record<number, { h: number }>
  columnData?: Record<number, { w: number }>
  mergeData?: Array<{ startRow: number; endRow: number; startColumn: number; endColumn: number }>
}

export interface IUniCellData {
  v?: string | number | boolean | null
  s?: IUniStyleData
  f?: string
  si?: string
}

export interface IUniStyleData {
  bl?: 1 | 0
  it?: 1 | 0
  ff?: string
  fs?: number
  fc?: IUniColor
  bg?: IUniColor
  ht?: 0 | 1 | 2
  vt?: 0 | 1 | 2
  tb?: 1 | 2 | 3   // WrapStrategy: 3=WRAP, 1=OVERFLOW, 2=CLIP
}

export interface IUniColor {
  rgb?: string
  th?: number
}

// ── Color helpers ─────────────────────────────────────────────────────────────

function ensureArgb(argb: string): string {
  if (!argb) return argb
  return argb.length === 6 ? `FF${argb}` : argb
}

function argbToRgb(argb: string): string {
  if (!argb || argb.length < 6) return '#000000'
  return `#${ensureArgb(argb).slice(2)}`
}

function parseColor(color: ExcelJS.Color | undefined): IUniColor | undefined {
  if (!color) return undefined
  const argb: string = (color as { argb?: string }).argb ?? ''
  if (argb) return { rgb: argbToRgb(argb) }
  return undefined
}

// Chinese font fallback: 宋体/黑体/仿宋 → SimSun/SimHei/FangSong
const CHINESE_FONT_MAP: Record<string, string> = {
  宋体: 'SimSun',
  黑体: 'SimHei',
  仿宋: 'FangSong',
  楷体: 'KaiTi',
  微软雅黑: 'Microsoft YaHei',
}

function resolveFontName(name: string | undefined): string | undefined {
  if (!name) return undefined
  return CHINESE_FONT_MAP[name] ?? name
}

// ── Style converter ────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function styleToUni(style: any): IUniStyleData | undefined {
  const uni: IUniStyleData = {}

  if (style.font) {
    const f = style.font
    if (f.bold) uni.bl = 1
    if (f.italic) uni.it = 1
    if (f.name) uni.ff = resolveFontName(f.name)
    if (f.size) uni.fs = f.size
    if (f.color) uni.fc = parseColor(f.color)
  }

  const fill = style.fill as { type?: string; fgColor?: ExcelJS.Color }
  if (fill && fill.type !== 'none' && fill.fgColor) {
    const bgColor = parseColor(fill.fgColor)
    if (bgColor) uni.bg = bgColor
  }

  if (style.alignment) {
    const a = style.alignment as { horizontal?: string; vertical?: string; wrapText?: boolean | number | string }
    if (a.horizontal) uni.ht = a.horizontal === 'left' ? 1 : a.horizontal === 'right' ? 2 : 0
    if (a.vertical) uni.vt = a.vertical === 'top' ? 1 : a.vertical === 'bottom' ? 3 : 2
    if (a.wrapText) uni.tb = 3
  }

  return Object.keys(uni).length > 0 ? uni : undefined
}

// ── Value converters ──────────────────────────────────────────────────────────

function formatDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function richTextToDisplay(richText: unknown[]): string {
  return richText.map((r) => (r as { text: string }).text).join('')
}

function formulaResultToDisplay(formula: string, result: unknown): string | number | boolean | null {
  if (result === null || result === undefined) return null
  if (typeof result === 'string' || typeof result === 'number' || typeof result === 'boolean') return result
  if (result instanceof Date) return formatDate(result)
  return formula
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function excelValueToUni(val: any): { v: IUniCellData['v']; f?: string } | null {
  if (val === null || val === undefined) return null

  if (typeof val === 'string') return { v: val.trim() || '' }
  if (typeof val === 'number') return { v: val }
  if (typeof val === 'boolean') return { v: val }
  if (val instanceof Date) return { v: formatDate(val) }

  if (typeof val === 'object') {
    if ('formula' in val && 'result' in val) {
      return { v: formulaResultToDisplay(String(val.formula), val.result), f: String(val.formula) }
    }
    if ('richText' in val) return { v: richTextToDisplay(val.richText as unknown[]) }
    if ('text' in val) return { v: String(val.text) }
    if ('error' in val) return { v: `#${val.error}` }
  }

  return { v: String(val) }
}

// ── Column letter to index ─────────────────────────────────────────────────────

export function colLetterToIndex(s: string): number {
  let idx = 0
  for (let i = 0; i < s.length; i++) {
    idx = idx * 26 + (s.charCodeAt(i) - 64)
  }
  return idx - 1
}

// ── Worksheet → Univer Sheet ────────────────────────────────────────────────────

export function worksheetToUniSheet(ws: Worksheet, sheetIndex: number): IUniSheet {
  const cellData: IUniSheet['cellData'] = {}
  const rowData: IUniSheet['rowData'] = {}
  const columnData: IUniSheet['columnData'] = {}
  const mergeData: IUniSheet['mergeData'] = []

  // Merge ranges
  const merges = (ws.model as { merges?: string[] })?.merges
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

  // Read column widths first (so rowLineCount can use them during eachRow)
  const colWidthMap: Record<number, number> = {}
  ws.eachColumnKey((col: any, colNumber: number) => {
    if (col.width) colWidthMap[colNumber - 1] = Math.round(col.width * 8.5)
  })

  // D列（index=3，项目特征描述）Excel可能未显式设置列宽，直接给默认值200
  const D_COL = 3
  if (!colWidthMap[D_COL]) colWidthMap[D_COL] = 200

  // Compute row heights based on wrapped-line estimation
  const rowLineCount: Record<number, number> = {}
  const BASE_H = 16  // px per line at typical font sizes

  ws.eachRow((row: any, rowNumber: number) => {
    const r = rowNumber - 1
    if (row.height) rowData[r] = { h: Math.round(row.height * 1.33) }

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

      // Estimate wrapped lines using the actual column width
      if (s?.tb === 3) {
        const text = String(raw.v ?? '')
        if (text) {
          const colW = colWidthMap[c] ?? 80
          const charsPerLine = Math.max(1, Math.floor((colW - 8) / 14))
          const lines = Math.max(1, Math.ceil(text.length / charsPerLine))
          if (lines > (rowLineCount[r] ?? 1)) rowLineCount[r] = lines
        }
      }
    })
  })

  // Apply wrapped-row heights, and cap all other rows at BASE_H
  for (const [rStr, lines] of Object.entries(rowLineCount)) {
    const r = Number(rStr)
    const excelH = rowData[r]?.h
    const h = excelH ? Math.max(excelH, BASE_H * lines) : BASE_H * lines
    rowData[r] = { h }
  }
  for (const [rStr, data] of Object.entries(rowData)) {
    const r = Number(rStr)
    if (!rowLineCount[r] && data.h > BASE_H) {
      rowData[r] = { h: BASE_H }
    }
  }

  // Fix row 3 (index=2) height: original Excel height is -1, set small
  rowData[2] = { h: 20 }

  // 动态查找含"合计"的行，A~J列高亮黄色
  const YELLOW_BG = { rgb: '#FFFF00' }
  for (const [rStr, colMap] of Object.entries(cellData)) {
    const r = Number(rStr)
    for (const [, cell] of Object.entries(colMap)) {
      const v = cell.v
      if (typeof v === 'string' && v.includes('合计')) {
        for (let col = 0; col <= 9; col++) {
          const existingCell = cellData[r]?.[col]
          cellData[r] = cellData[r] ?? {}
          if (existingCell) {
            cellData[r][col] = { ...existingCell, s: { ...existingCell.s, bg: YELLOW_BG } }
          } else {
            cellData[r][col] = { v: '', s: { bg: YELLOW_BG } }
          }
        }
        break
      }
    }
  }

  // Fill columnData using colWidthMap
  for (const [cStr, w] of Object.entries(colWidthMap)) {
    columnData[Number(cStr)] = { w }
  }
  if (!columnData[D_COL]) columnData[D_COL] = { w: 200 }

  const sheetId = `sheet-${sheetIndex}`
  const sheetName = ws.name ?? `Sheet ${sheetIndex + 1}`

  return { id: sheetId, name: sheetName, cellData, rowData, columnData, mergeData }
}
