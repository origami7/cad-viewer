/**
 * Drawing 页面弹窗状态聚合管理
 *
 * 集中管理 Excel 查看、表格结果、IFC 楼层选择、风险报告等弹窗的开关状态，
 * 消除散落在组件各处的 `ref(false)` 声明。
 *
 * 使用方式：
 * ```ts
 * const modals = useDrawingModals()
 *
 * // 在模板中直接绑定
 * <ExcelViewerModal v-if="modals.excel.visible" ... />
 *
 * // 通过函数打开（自动填充数据）
 * modals.openExcel(url, title)
 *
 * // 通过组合方法获取多个 ref（减少模板中的属性访问）
 * const { visible: excelVisible, url: excelUrl } = modals.excel
 * ```
 */

import { ref } from 'vue'
import type { TableCardData } from '@/types/chat-sidebar'

// ─── Excel 弹窗状态 ──────────────────────────────────────────────────────────

export interface ExcelModalState {
  visible: ReturnType<typeof ref<boolean>>
  url: ReturnType<typeof ref<string>>
  title: ReturnType<typeof ref<string>>
  open: (url: string, title?: string) => void
  close: () => void
}

// ─── Table 弹窗状态 ─────────────────────────────────────────────────────────

export interface TableModalState {
  visible: ReturnType<typeof ref<boolean>>
  data: ReturnType<typeof ref<TableCardData | null>>
  open: (card: TableCardData) => void
  close: () => void
}

// ─── IFC 楼层选择弹窗状态 ────────────────────────────────────────────────────

export interface IfcModalState {
  visible: ReturnType<typeof ref<boolean>>
  /** 确认楼层后，关闭 IFC 选择弹窗并打开外部三维查看窗口 */
  openWithFloor: (floorRecord: { id: number }, projectId: number) => void
}

// ─── Risk 风险报告弹窗状态 ───────────────────────────────────────────────────

export interface RiskModalState {
  visible: ReturnType<typeof ref<boolean>>
  open: () => void
}

// ─── Composable ──────────────────────────────────────────────────────────────

export function useDrawingModals() {
  // ─── Excel 查看弹窗 ───────────────────────────────────────────────────

  const excelVisible = ref(false)
  const excelUrl = ref('')
  const excelTitle = ref('')

  function openExcel(url: string, title?: string) {
    excelUrl.value = url
    excelTitle.value = title ?? '工程量清单'
    excelVisible.value = true
  }

  function closeExcel() {
    excelVisible.value = false
    excelUrl.value = ''
    excelTitle.value = ''
  }

  // ─── Table 查看弹窗 ───────────────────────────────────────────────────

  const tableVisible = ref(false)
  const tableData = ref<TableCardData | null>(null)

  function openTable(card: TableCardData) {
    tableData.value = { ...card }
    tableVisible.value = true
  }

  function closeTable() {
    tableVisible.value = false
    tableData.value = null
  }

  // ─── IFC 楼层选择弹窗 ─────────────────────────────────────────────────

  const ifcVisible = ref(false)

  function openIfc() {
    ifcVisible.value = true
  }

  function openIfcWithFloor(floorRecord: { id: number }, projectId: number) {
    ifcVisible.value = false
    const url = `http://192.168.31.203:5714/?projectId=${projectId}&floorId=${floorRecord.id}`
    window.open(url, '_blank')
  }

  // ─── Risk 风险报告弹窗 ─────────────────────────────────────────────────

  const riskVisible = ref(false)

  function openRisk() {
    riskVisible.value = true
  }

  return {
    excel: {
      visible: excelVisible,
      url: excelUrl,
      title: excelTitle,
      open: openExcel,
      close: closeExcel,
    },

    table: {
      visible: tableVisible,
      data: tableData,
      open: openTable,
      close: closeTable,
    },

    ifc: {
      visible: ifcVisible,
      open: openIfc,
      openWithFloor: openIfcWithFloor,
    },

    risk: {
      visible: riskVisible,
      open: openRisk,
    },
  }
}

export type DrawingModals = ReturnType<typeof useDrawingModals>
