<template>
  <div class="drawing-page">
    <!-- 左侧：对话与进度侧边栏 -->
    <ChatSidebar
      :messages="messages"
      :steps="steps"
      :logs="logs"
      :sub-step-status-map="subStepStatusMap"
      :node-status-map="nodeStatusMap"
      :input-text="inputText"
      :chat-mode="chatMode"
      :generating-bill="generatingBill"
      :generating-bim="generatingBim"
      :project-id="store.projectId ?? 0"
      :placeholder="hasCompletedTask ? '输入查询内容，我会根据项目数据回答...' : '请输入你的工程算量需求...'"
      @back="handleBack"
      @send="handleSend"
      @update:input-text="inputText = $event"
      @update:chat-mode="chatMode = $event"
      @export-bill="handleExportBill"
      @generate-bim="handleGenerateBim"
      @open-excel="modals.excel.open"
      @open-table="modals.table.open"
      @open-bim-model="handleOpenBimModel"
      @open-bim-report="handleOpenBimReport"
      @ai-fix="modals.risk.open"
      @task-complete="hasCompletedTask = true"
    />

    <!-- 中间：工程量清单侧边栏 -->
    <ChecklistSidebar
      v-model:collapsed="sidebarCollapsed"
      :project-id="store.projectId ?? 0"
      :tree-data="billTree"
      :bill-loading="billLoading"
      :all-steps-completed="allStepsCompleted"
      @node-select="handleNodeSelect"
      @detail-select="handleDetailSelect"
      @ai-fix="modals.risk.open"
    />

    <!-- 右侧：CAD 画布 -->
    <div :class="['drawing-main', { 'sidebar-collapsed': sidebarCollapsed }]">
      <MlCadViewer
        locale="en"
        :local-file="store.selectedFile ?? undefined"
        :mode="selectedMode"
        @create="onViewerCreate"
        base-url="https://cdn.jsdelivr.net/gh/mlightcad/cad-data@main/"
      />

      <!-- 扫描效果遮罩层：任意步骤 running 时显示 -->
      <Transition name="scan-fade">
        <div v-if="scanning" class="scan-overlay" aria-hidden="true">
          <div class="scan-beam" />
        </div>
      </Transition>

      <!-- Step2 主体构件识别 - AI 取景器扫描框 -->
      <Transition name="viewfinder-fade">
        <div
          v-if="step2ScanState.active"
          class="step2-viewfinder"
          aria-hidden="true"
        >
          <!-- 四角装饰 -->
          <span class="vf-corner vf-tl" />
          <span class="vf-corner vf-tr" />
          <span class="vf-corner vf-bl" />
          <span class="vf-corner vf-br" />

          <!-- 取景器内扫描线 -->
          <div class="vf-scan-area">
            <div class="scan-beam" />
          </div>
        </div>
      </Transition>

      <!-- Step2 主体构件识别 - 图框漫游扫描进度指示器 -->
      <Transition name="highlight-fade">
        <div
          v-if="step2ScanState.waiting || step2ScanState.active"
          class="step2-scan-indicator"
          aria-hidden="true"
        >
          <div class="scan-indicator-content">
            <div class="scan-indicator-title">
            <span class="scan-dot waiting" />
            {{ step2ScanState.active ? '正在扫描平面图' : '等待中...' }}
          </div>
            <div class="scan-indicator-progress">
              <div class="scan-indicator-bar">
                <div
                  class="scan-indicator-fill"
                  :style="{ width: (step2ScanState.active ? step2ScanState.progress : 0) + '%' }"
                />
              </div>
              <div class="scan-indicator-text">
                <template v-if="step2ScanState.active">
                  {{ step2ScanState.currentIndex + 1 }} / {{ step2ScanState.totalFrames }}
                  <template v-if="step2ScanState.currentCanvas">
                    — {{ step2ScanState.currentCanvas.name }}
                  </template>
                </template>
                <template v-else>
                  等待图纸加载完成后开始扫描...
                </template>
              </div>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 三维模型查看胶囊按钮（悬浮在画布右上角） -->
      <button
        class="capsule-btn capsule-btn--ifc"
        :disabled="!allStepsCompleted"
        @click="modals.ifc.open"
      >
        <span>三维模型查看</span>
        <el-icon><ArrowRight /></el-icon>
      </button>
    </div>

    <!-- Excel 查看弹窗（叠加在 CAD 上方） -->
    <ExcelViewerModal
      v-if="modals.excel.visible.value"
      :excel-url="modals.excel.url.value"
      :title="modals.excel.title.value"
      @close="modals.excel.close"
    />

    <!-- text2sql 表格结果弹窗 -->
    <TableViewerModal
      v-if="modals.table.visible.value && modals.table.data.value"
      :data="modals.table.data.value"
      @close="modals.table.close"
    />

    <!-- IFC 楼层选择弹窗 -->
    <IfcViewerModal
      v-if="modals.ifc.visible.value"
      v-model="modals.ifc.visible.value"
      :project-id="store.projectId ?? 0"
      @confirm="(floor: import('../api/floor').FloorRecord) => modals.ifc.openWithFloor(floor, store.projectId ?? 0)"
    />

    <!-- AI 识别修改提示 — 风险报告弹窗 -->
    <RiskReportModal
      v-if="modals.risk.visible.value"
      :project-id="store.projectId ?? 0"
      @close="modals.risk.visible.value = false"
    />
  </div>
</template>

<script setup lang="ts">
import {
  AcApDocManager,
  AcEdCommandStack,
  AcEdOpenMode,
} from '@mlightcad/cad-simple-viewer'
import { AcGeBox2d } from '@mlightcad/data-model'
import { MlCadViewer } from '@mlightcad/cad-viewer'
import { ElMessage } from 'element-plus'
import { ArrowRight } from '@element-plus/icons-vue'
import { onUnmounted, ref, computed } from 'vue'
import { AcApQuitCmd } from '../commands'
import { parseSingleCenter, parseDualCenter } from '@/utils/centerCoords'
import ChatSidebar from '../components/drawing-page/ChatSidebar.vue'
import ChecklistSidebar from '../components/drawing-page/ChecklistSidebar.vue'
import ExcelViewerModal from '../components/drawing-page/ExcelViewerModal.vue'
import TableViewerModal from '../components/drawing-page/TableViewerModal.vue'
import IfcViewerModal from '../components/drawing-page/IfcViewerModal.vue'
import RiskReportModal from '../components/drawing-page/RiskReportModal.vue'
import type {
  BillNode,
  ChatMessage,
  ChatMode,
} from '@/types/chat-sidebar'
import type { CanvasDto, ProjectCanvasResponse, ComponentDetailDto } from '../api/project'
import type { LocationMarker } from '../composables/drawing-page'
import {
  createBBox,
  clearAllBBoxes,
  useDrawingModals,
  useCalculationTask,
  useCalculationSteps,
  useQtoExport,
  useBimExport,
  useLocationMarkers,
  createLine,
  clearAllLines,
  createLocationMarker,
  useStep2Scanning,
} from '../composables/drawing-page'
import {
  getCanvas,
  getResultApi,
  canvasAskApi,
  addDrawingProjectMessageApi,
  getComponent,
} from '../api/project'
import { initializeLocale } from '../locale'
import { store, user } from '../store'

// Props & Emits
const emit = defineEmits<{
  (e: 'back'): void
  (e: 'update:inputText', value: string): void
}>()

// State
const selectedMode = ref<AcEdOpenMode>(AcEdOpenMode.Write)
const sidebarCollapsed = ref(false)

const inputText = ref('')

// ─── 弹窗 ──────────────────────────────────────────────────────────────
const modals = useDrawingModals()

// ─── 算量流程 ──────────────────────────────────────────────────────────
const {
  steps,
  logs,
  billTree,
  billLoading,
  startPolling,
  abortPolling,
  seedProgress,
  setOnCanvasReady,
  buildBillTreeFromComponent,
  nodeStatusMap,
  subStepStatusMap,
} = useCalculationTask()

// ─── 计量任务完成标志 ─────────────────────────────────────────────────
const hasCompletedTask = ref(false)

// CAD 画布扫描效果：仅步骤1（预处理）running 时显示
const scanning = computed(() => steps.value.some((s) => s.id === 1 && s.status === 'running'))

// Step2（主体构件识别）状态：用于驱动漫游扫描动画
const step2Running = computed(() => steps.value.some((s) => s.id === 2 && s.status === 'running'))
const step2EstimatedDuration = computed(() => {
  const step2 = steps.value.find((s) => s.id === 2)
  return step2?.estimatedDuration ?? 180
})

const { allStepsCompleted } = useCalculationSteps(
  () => steps.value,
  nodeStatusMap,
  () => { hasCompletedTask.value = true },
)

/** 对话模式：text2sql 查询数据报表，或 qa 图纸问答检索知识库 */
const chatMode = ref<ChatMode>('qa')

/** 图纸问答多轮会话 ID（buzTaskId），由后端自动生成时返回 */
const buzTaskId = ref<string | null>(null)

// ─── 定位点标注 ───────────────────────────────────────────────────────
const {
  addLocationMarkers,
  getLocationMarkerLayerNames,
  removeLocationMarker,
} = useLocationMarkers()

// ─── 统一消息列表（role 区分 user / ai，isProgress 标记算量消息） ───────────
const messages = ref<ChatMessage[]>([])

// 进入页面时若已有 projectId，直接启动轮询（从 store 恢复状态）
if (store.projectId !== null) {
  if (store.inputText) {
    messages.value.push({ role: 'user', text: store.inputText })
    messages.value.push({
      role: 'ai',
      text: '正在进行工程量计算，请稍候...',
      isProgress: true,
    })
    store.inputText = ''
  }
  seedProgress()
  startPolling(store.projectId)
}

// Canvas list (populated after drawing-split completes)
const canvasList = ref<CanvasDto[]>([])

// DWG → DXF 转换后的文件 URL（由 getCanvas 接口返回）
const dwg2dxfUrl = ref<string>('')

// Canvas list (populated after drawing-split completes)

// Initialize
const onViewerCreate = () => {
  initializeLocale()
  const register = AcApDocManager.instance.commandManager
  register.addCommand(
    AcEdCommandStack.SYSTEMT_COMMAND_GROUP_NAME,
    'quit',
    'quit',
    new AcApQuitCmd()
  )
  register.addCommand(
    AcEdCommandStack.SYSTEMT_COMMAND_GROUP_NAME,
    'exit',
    'exit',
    new AcApQuitCmd()
  )
  console.log('[DEBUG] CAD Viewer created.')
}

/** SQL 查询结果标注的 CAD layer 名称（需与 markRowsOnCanvas / clear 时保持一致） */
const SQL_RESULT_LAYER = '$sql_result_center'

/** 将 getCanvas 返回的图纸列表中的 picFrame 渲染为 BBox 边界框 */
function renderPicFrameBBoxes(canvasList_: CanvasDto[]) {
  clearAllBBoxes()
  let bboxCount = 0
  for (const canvas of canvasList_) {
    if (canvas.picFrame && canvas.picFrame.length === 4) {
      const [x1, y1, x2, y2] = canvas.picFrame
      const layerName = `$PIC_FRAME_${canvas.id.replace(/-/g, '_')}`
      createBBox({
        points: [
          { x: x1, y: y1 },
          { x: x2, y: y1 },
          { x: x2, y: y2 },
          { x: x1, y: y2 },
        ],
        color: '#FF6600',
        layerName,
      })
      bboxCount++
      console.log(`[DEBUG] BBox for "${canvas.name}":`, { x1, y1, x2, y2 })
    }
  }
  if (bboxCount > 0) {
    ElMessage.info(`已在画布渲染 ${bboxCount} 个 picFrame 边界框`)
  }
  return bboxCount
}

/**
 * 解析 anchorPoint：支持字符串 JSON 和对象两种格式
 * 字符串格式: "{\"axis_key\": \"E-1\", \"x\": 172602.415, \"y\": 156157.830}"
 * 对象格式:   { axis_key: "E-1", x: 172602.415, y: 156157.830 }
 */
function parseAnchorPoint(raw: CanvasDto['anchorPoint']):
  { axis_key: string; x: number; y: number } | null {
  if (!raw) return null
  try {
    const point = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (typeof point.x === 'number' && typeof point.y === 'number') {
      return point as { axis_key: string; x: number; y: number }
    }
  }
  catch { /* ignore parse error */ }
  return null
}

function renderAnchorPoints(canvasList_: CanvasDto[]) {
  const markers: LocationMarker[] = []
  for (const canvas of canvasList_) {
    const point = parseAnchorPoint(canvas.anchorPoint)
    if (!point) continue
    const { axis_key, x, y } = point
    console.log(`[DEBUG] AnchorPoint for "${canvas.name}":`, { axis_key, x, y })
    // 使用独立 layer，确保与 SQL 查询结果（$sql_result_center）隔离，永不被 markRowsOnCanvas 误清
    const layerName = `$anchor_point_${canvas.id.replace(/-/g, '_')}`
    markers.push({
      x,
      y,
      label: axis_key || canvas.name,
      color: '#FF0000',
      lineWidth: 50,
      layerName,
    })
  }
  if (markers.length > 0) {
    addLocationMarkers(markers)
    ElMessage.info(`已在画布标注 ${markers.length} 个定位点`)
  }
  return markers.length
}
// ─────────────────────────────────────────────────────────────────────────────

function handleSend() {
  if (!inputText.value.trim()) {
    if (hasCompletedTask.value) {
      ElMessage.warning('请输入查询内容')
    } else {
      ElMessage.warning('请输入算量需求')
    }
    return
  }

  // 推入用户消息
  messages.value.push({
    role: 'user',
    text: inputText.value,
  })

  if (!hasCompletedTask.value) {
    // ── 首次发送 → 计量任务流程（保持原有逻辑）────────────────────────
    messages.value.push({
      role: 'ai',
      text: '正在进行工程量计算，请稍候...',
      isProgress: true,
    })

    seedProgress()

    if (store.projectId !== null) {
      startPolling(store.projectId)
    }
  } else {
    // ── 后续发送 → 根据 chatMode 路由 ─────────────────────────────────
    if (chatMode.value === 'qa') {
      handleQaSend(inputText.value)
    } else {
      handleChatSend(inputText.value)
    }
  }

  // Clear input
  inputText.value = ''
  emit('update:inputText', '')
}

const handleBack = () => {
  emit('back')
}

/**
 * text2sql 对话发送流程：调用 getResultApi，追加 tableCard 消息，
 * 若返回行中包含 center 字段则自动在 CAD 画布上标注并跳转。
 */
async function handleChatSend(query: string) {
  if (store.projectId === null) {
    ElMessage.error('项目 ID 不存在，无法发起查询')
    return
  }

  const placeholderIdx = messages.value.length
  messages.value.push({
    role: 'ai',
    text: '正在查询数据，请稍候...',
    isStreaming: true,
  })

  try {
    const result = await getResultApi({ projectId: store.projectId, query })
    const record = result.data?.records?.[0]
    const tableType = result.data?.type

    if (!record) {
      messages.value[placeholderIdx] = {
        role: 'ai',
        text: '未查询到相关数据，请尝试其他表述。',
      }
      return
    }

    messages.value[placeholderIdx] = {
      role: 'ai',
      text: '',
      tableCard: {
        reportName: record.reportName,
        columns: record.columns,
        total: record.total,
        rows: record.rows,
        type: tableType === 1 || tableType === 2 ? tableType : 1,
      },
    }

    // 若返回数据中包含 center 字段，自动标注并跳转
    markRowsOnCanvas(record.rows)
  }
  catch (err) {
    messages.value[placeholderIdx] = {
      role: 'ai',
      text: `查询失败：${(err as Error).message}`,
    }
  }
}

/**
 * 遍历 rows，若单元格 key 为 'center' 且值非空，
 * 则在 CAD 画布上绘制标注（单点 → 定位标记，双点 → 线段），
 * 完成后自动框选所有坐标。
 */
function markRowsOnCanvas(rows: Record<string, unknown>[]) {
  // 仅清除 SQL 查询结果层（$sql_result_center），保留 anchor_point_* 等常驻标注
  if (getLocationMarkerLayerNames().includes(SQL_RESULT_LAYER)) {
    removeLocationMarker(SQL_RESULT_LAYER)
  }
  clearAllLines()

  const allPoints: { x: number; y: number }[] = []
  const COLOR = '#52c41a'

  for (const row of rows) {
    const centerVal = row['center']
    if (!centerVal || typeof centerVal !== 'string') continue

    const dual = parseDualCenter(centerVal)
    if (dual) {
      createLine({
        points: [dual[0], dual[1]],
        color: COLOR,
        layerName: SQL_RESULT_LAYER,
      })
      allPoints.push(dual[0], dual[1])
    }
    else {
      const single = parseSingleCenter(centerVal)
      if (!single) continue
      const [x, y] = single
      createLocationMarker({
        x,
        y,
        color: COLOR,
        layerName: SQL_RESULT_LAYER,
      })
      allPoints.push({ x, y })
    }
  }

  if (allPoints.length > 0) {
    zoomToAllPoints(allPoints)
  }
}

/** 框选所有坐标点 */
function zoomToAllPoints(points: { x: number; y: number }[]) {
  try {
    const view = AcApDocManager.instance.curView
    if (!view) return
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const pad = 300
    const box = new AcGeBox2d()
    box.set(
      { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad },
      { x: Math.max(...xs) + pad, y: Math.max(...ys) + pad },
    )
    view.zoomTo(box, 1)
    console.log(`[handleChatSend] 标注完成，共 ${points.length} 个坐标`)
  }
  catch (e) {
    console.warn('[handleChatSend] zoomToAllPoints 失败:', e)
  }
}

/**
 * 图纸问答流程：调用 canvasAskApi（SSE），流式更新 text 字段，
 * 完成后调用 addDrawingProjectMessageApi 入库。
 */
async function handleQaSend(question: string) {
  if (store.projectId === null) {
    ElMessage.error('项目 ID 不存在，无法发起问答')
    return
  }

  const placeholderIdx = messages.value.length
  messages.value.push({
    role: 'ai',
    text: '正在检索知识库并生成回答...',
    isStreaming: true,
  })

  try {
    const userId = user.id ? user.id.toString() : 'anonymous'
    let finalAnswer = ''
    let finalSources: Array<{ id: number; text: string; score: number }> = []

    await canvasAskApi({
      user_question: question,
      project_id: store.projectId,
      user_id: userId,
      conversation_id: buzTaskId.value ?? undefined,
    }, (event) => {
      const msg = messages.value[placeholderIdx]
      if (!msg) return

      switch (event.type) {
        case 'progress':
          if (event.text) msg.text += event.text
          break
        case 'answer':
          if (event.answer) {
            finalAnswer += event.answer
            msg.text = `正在检索知识库并生成回答...\n\n${finalAnswer}`
          }
          break
        case 'done':
          msg.isStreaming = false
          if (event.answer) {
            finalAnswer = event.answer
            msg.text = finalAnswer
          }
          if (event.sources) finalSources = event.sources
          break
        case 'error':
          msg.isStreaming = false
          msg.text = `问答出错：${event.error}`
          break
      }
    })

    // 入库
    await addDrawingProjectMessageApi({
      projectId: store.projectId,
      buzTaskId: buzTaskId.value ?? undefined,
      question,
      answer: finalAnswer,
      sources: JSON.stringify(finalSources),
    })
  }
  catch (err) {
    messages.value[placeholderIdx] = {
      role: 'ai',
      text: `问答失败：${(err as Error).message}`,
    }
  }
}

const { generatingBill, startExport, abortQtoPoll } = useQtoExport()
const { generatingBim, startBimExport, abortBimPoll } = useBimExport()

/** 清单导出 */
async function handleExportBill() {
  if (store.projectId === null) {
    ElMessage.warning('项目 ID 不存在，无法生成清单')
    return
  }

  await startExport(store.projectId, (payload) => {
    messages.value.push({
      role: 'ai',
      text: '',
      qtoCard: payload,
    })
  })
}

/** BIM 模型导出 */
async function handleGenerateBim() {
  if (store.projectId === null) {
    ElMessage.warning('项目 ID 不存在，无法生成BIM模型')
    return
  }

  await startBimExport(store.projectId, (payload) => {
    messages.value.push({
      role: 'ai',
      text: '',
      bimCard: {
        title: payload.title,
        subtitle: payload.subtitle,
        bimUrl: payload.bimUrl,
        bimReportUrl: payload.bimReportUrl,
      },
    })
  })
}

/** 打开 BIM 模型 */
function handleOpenBimModel(url: string) {
  window.open(url, '_blank')
}

/** 打开 BIM 报告 */
function handleOpenBimReport(url: string) {
  window.open(url, '_blank')
}

async function handleCanvasReady() {
  if (store.projectId === null) return
  try {
    const result: ProjectCanvasResponse = await getCanvas(store.projectId)
    canvasList.value = result.list
    dwg2dxfUrl.value = result.dwg2dxfUrl ?? ''
    renderPicFrameBBoxes(result.list)
    renderAnchorPoints(result.list)
    ElMessage.success(`已加载 ${result.list.length} 张图纸`)

    // 算量流程完成后尝试加载工程量清单
    await loadBillTree()
  }
  catch (err) {
    ElMessage.error((err as Error).message || '获取图纸列表失败')
  }
}

// drawing-split 完成后加载图纸列表
setOnCanvasReady(handleCanvasReady)

// ─── Step2 主体构件识别 - 漫游式局部搜索扫描 ───────────────────────────
const { scanState: step2ScanState } = useStep2Scanning(
  canvasList,
  () => step2Running.value,
  step2EstimatedDuration.value,
  {
    /**
     * 每次切换到新图框时，自动缩放 CAD 视口到该图框范围
     */
    onScanFrame: (canvas) => {
      zoomToPicFrame(canvas)
    },
    /**
     * 扫描完成时，恢复到整体视图（可选）
     */
    onScanComplete: () => {
      console.log('[Step2Scan] 主体构件识别扫描已完成')
    },
  },
)

/**
 * 将 CAD 视口缩放至指定图框的 picFrame 范围
 */
function zoomToPicFrame(canvas: CanvasDto) {
  try {
    const view = AcApDocManager.instance.curView
    if (!view) return

    const picFrame = canvas.picFrame
    if (!picFrame || picFrame.length !== 4) return

    const [x1, y1, x2, y2] = picFrame
    const pad = Math.max((x2 - x1) * 0.05, 100) // 5% padding or min 100
    const box = new AcGeBox2d()
    box.set(
      { x: x1 - pad, y: y1 - pad },
      { x: x2 + pad, y: y2 + pad },
    )
    view.zoomTo(box, 1)
    console.log(`[Step2Scan] 缩放至图框 "${canvas.name}":`, picFrame)
  }
  catch (e) {
    console.warn('[Step2Scan] zoomToPicFrame 失败:', e)
  }
}

/** 从后端获取工程量清单并构建树 */
async function loadBillTree() {
  if (store.projectId === null) return
  try {
    const result = await getComponent(store.projectId)
    const built = buildBillTreeFromComponent(result)
    billTree.value = built
    if (built.length > 0) {
      const count = built.reduce((sum: number, n: BillNode) => sum + countLeaves(n), 0)
      ElMessage.success(`已加载 ${count} 条工程量清单`)
    }
  }
  catch {
    // 无数据时保持 billTree 为空
  }
}

function countLeaves(node: BillNode): number {
  if (node.isLeaf) return 1
  return (node.children ?? []).reduce((sum: number, c: BillNode) => sum + countLeaves(c), 0)
}

/** 清单节点选中 → 在 CAD 视图中定位 */
function handleNodeSelect(node: BillNode) {
  if (!node.coordinates) {
    if (node.elementId) {
      console.log(`[ChecklistSidebar] 选中构件 elementId=${node.elementId}，暂无坐标数据`)
    }
    return
  }
  try {
    const view = AcApDocManager.instance.curView
    const { AcGeBox2d } = (window as any).__mlightcad_data_model || {}
    if (typeof AcGeBox2d !== 'undefined' && view) {
      const pad = 20
      const { x, y } = node.coordinates
      const box = new AcGeBox2d()
      box.set(
        { x: x - pad, y: y - pad },
        { x: x + pad, y: y + pad },
      )
      view.zoomTo(box, 1.5)
      console.log(`[ChecklistSidebar] 缩放至节点 ${node.name} 坐标 (${x}, ${y})`)
    }
  }
  catch (e) {
    console.warn('[ChecklistSidebar] CAD 视图定位失败:', e)
  }
}

onUnmounted(() => {
  abortPolling()
  abortQtoPoll()
  abortBimPoll()
})

function handleDetailSelect(detail: ComponentDetailDto) {
  console.log('--- handleDetailSelect 触发 ---')
  console.log('detail.center:', detail.center)

  if (!detail.center) {
    console.warn('-> center 字段为空，跳过缩放')
    return
  }

  const dual = parseDualCenter(detail.center)
  if (dual) {
    console.log(`-> 双坐标，缩放至两个端点: (${dual[0].x}, ${dual[0].y}) → (${dual[1].x}, ${dual[1].y})`)
    zoomToTwoPoints(dual[0], dual[1], detail.legend)
    return
  }

  const single = parseSingleCenter(detail.center)
  if (!single) {
    console.warn('-> parseSingleCenter 解析失败，原始值:', detail.center)
    return
  }
  const [x, y] = single
  console.log(`-> 单坐标，缩放至: (${x}, ${y})`)
  zoomToSinglePoint(x, y, detail.legend)
}

function zoomToSinglePoint(x: number, y: number, label: string) {
  try {
    const view = AcApDocManager.instance.curView
    if (!view) {
      console.warn('-> zoomToSinglePoint: curView 不可用')
      return
    }
    const pad = 200
    const box = new AcGeBox2d()
    box.set({ x: x - pad, y: y - pad }, { x: x + pad, y: y + pad })
    view.zoomTo(box, 1)
    console.log(`-> 缩放完成，单点 (${x}, ${y})，pad=${pad}，构件=${label}`)
  }
  catch (e) {
    console.warn('-> zoomToSinglePoint 失败:', e)
  }
}

function zoomToTwoPoints(p1: { x: number; y: number }, p2: { x: number; y: number }, label: string) {
  try {
    const view = AcApDocManager.instance.curView
    if (!view) {
      console.warn('-> zoomToTwoPoints: curView 不可用')
      return
    }
    const minX = Math.min(p1.x, p2.x)
    const minY = Math.min(p1.y, p2.y)
    const maxX = Math.max(p1.x, p2.x)
    const maxY = Math.max(p1.y, p2.y)
    const box = new AcGeBox2d()
    box.set({ x: minX, y: minY }, { x: maxX, y: maxY })
    view.zoomTo(box, 1)
    console.log(`-> 缩放完成，线段 [(${p1.x}, ${p1.y}) → (${p2.x}, ${p2.y})]，构件=${label}`)
  }
  catch (e) {
    console.warn('-> zoomToTwoPoints 失败:', e)
  }
}
</script>

<style scoped>
.drawing-page {
  flex: 1;
  min-width: 0;
  display: flex;
  position: relative;
  overflow: hidden;
  background-color: #f6f8fa;
}

/* CAD 主区域 */
.drawing-main {
  flex: 1;
  position: relative;
  min-width: 0;
  overflow: hidden;
}

/* CAD 底部状态栏响应式 */
.drawing-main :deep(.ml-status-bar) {
  width: 100%;
  max-width: 100%;
  overflow: hidden;
  flex-wrap: wrap;
}

.drawing-main :deep(.ml-status-bar-left),
.drawing-main :deep(.ml-status-bar-right) {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.drawing-main :deep(.ml-status-bar-left-button-group),
.drawing-main :deep(.ml-status-bar-right-button-group) {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}

.drawing-main :deep(.ml-status-bar-layout-button),
.drawing-main :deep(.ml-status-bar-current-pos),
.drawing-main :deep(.ml-warning-button),
.drawing-main :deep(.ml-notification-button),
.drawing-main :deep(.ml-toggle-button),
.drawing-main :deep(.ml-point-style-button),
.drawing-main :deep(.ml-osnap-setting-button),
.drawing-main :deep(.ml-setting-button) {
  flex-shrink: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 覆盖 MlCadViewer 的固定定位，使其适应父容器 */
.drawing-main :deep(.ml-cad-viewer-container) {
  position: absolute !important;
  inset: 0;
}

/* 强制状态栏使用 absolute 定位以适应父容器宽度 */
.drawing-main :deep(.ml-status-bar) {
  position: absolute !important;
  width: 100% !important;
  left: 0 !important;
  right: auto !important;
  max-width: none !important;
  overflow: visible !important;
}

/* 确保页脚也是绝对定位 */
.drawing-main :deep(.ml-cad-footer) {
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  width: 100% !important;
}

/* ── 三维模型查看胶囊按钮（悬浮在画布右上角） ────────────────────── */
.capsule-btn {
  position: absolute;
  top: 16px;
  right: 16px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 14px;
  background: #ffffff;
  border: 1px solid #d9f7bf;
  border-radius: 100px;
  font-size: 13px;
  color: #333;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s, color 0.2s, box-shadow 0.2s;
  z-index: 10;
}

.capsule-btn:hover:not(:disabled) {
  background: #52c41a;
  border-color: #52c41a;
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(82, 196, 26, 0.3);
}

.capsule-btn:hover:not(:disabled) .el-icon {
  transform: translateX(2px);
}

.capsule-btn .el-icon {
  font-size: 13px;
  transition: transform 0.2s;
}

.capsule-btn:disabled {
  background: #f5f5f5;
  border-color: #e0e0e0;
  color: #aaa;
  cursor: not-allowed;
  box-shadow: none;
}

/* ── CAD 扫描效果遮罩层 ──────────────────────────────────────────── */
.scan-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 9;
  /* 蓝色微光底板 + 网格线 */
  background:
    /* 水平网格线 */
    repeating-linear-gradient(
      0deg,
      transparent 0px,
      transparent 49px,
      rgba(43, 77, 255, 0.1) 49px,
      rgba(43, 77, 255, 0.1) 50px
    ),
    /* 垂直网格线 */
    repeating-linear-gradient(
      90deg,
      transparent 0px,
      transparent 49px,
      rgba(43, 77, 255, 0.1) 49px,
      rgba(43, 77, 255, 0.1) 50px
    ),
    /* 微弱蓝色底板 */
    linear-gradient(
      180deg,
      rgba(43, 77, 255, 0.02) 0%,
      rgba(43, 77, 255, 0.01) 50%,
      rgba(43, 77, 255, 0.03) 100%
    );
}

/* 雷达余晖层：扫描后残留的数据场 */
.scan-overlay::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(
    ellipse 100% 2px at 50% 0%,
    rgba(43, 77, 255, 0.15) 0%,
    transparent 100%
  );
  animation: radar-afterglow 3s ease-in-out infinite;
  pointer-events: none;
}

/* 扫描余晖动画：跟随主光束 */
@keyframes radar-afterglow {
  0% {
    transform: translateY(-20px);
    opacity: 0;
  }
  5% {
    opacity: 0.8;
  }
  45% {
    transform: translateY(100vh);
    opacity: 0.8;
  }
  55% {
    transform: translateY(100vh);
    opacity: 0.8;
  }
  95% {
    opacity: 0.8;
  }
  100% {
    transform: translateY(calc(100vh + 20px));
    opacity: 0;
  }
}

/* ── 科幻激光扫描光束 ───────────────────────────────────────────── */
.scan-beam {
  position: absolute;
  left: 0;
  right: 0;
  height: 2px;
  /* 纯白核心 + #2B4DFF 高斯发光边缘 */
  background: linear-gradient(
    to bottom,
    transparent 0%,
    rgba(43, 77, 255, 0.3) 35%,
    rgba(43, 77, 255, 0.9) 45%,
    rgba(255, 255, 255, 1) 50%,
    rgba(43, 77, 255, 0.9) 55%,
    rgba(43, 77, 255, 0.3) 65%,
    transparent 100%
  );
  box-shadow:
    0 0 4px 1px rgba(43, 77, 255, 1),
    0 0 12px 3px rgba(43, 77, 255, 0.7),
    0 0 30px 8px rgba(43, 77, 255, 0.4),
    0 0 60px 16px rgba(43, 77, 255, 0.15);
  will-change: transform, opacity;
  animation: scan-beam-sweep 3s ease-in-out infinite;
}

/* 多层拖尾：模拟数据场余晖 */
.scan-beam::before {
  content: '';
  position: absolute;
  left: -20%;
  right: -20%;
  top: -100px;
  height: 104px;
  background:
    /* 第1层：最远淡出 */
    radial-gradient(
      ellipse 80% 100% at 50% 0%,
      rgba(43, 77, 255, 0.02) 0%,
      transparent 100%
    ),
    /* 第2层：中距离渐变 */
    linear-gradient(
      to bottom,
      transparent 0%,
      transparent 15%,
      rgba(43, 77, 255, 0.01) 30%,
      rgba(43, 77, 255, 0.04) 50%,
      rgba(43, 77, 255, 0.08) 70%,
      rgba(43, 77, 255, 0.15) 85%,
      rgba(43, 77, 255, 0.3) 95%,
      rgba(255, 255, 255, 0.6) 100%
    );
  will-change: transform, opacity;
  pointer-events: none;
}

/* 第3层：近场辉光 */
.scan-beam::after {
  content: '';
  position: absolute;
  left: -10%;
  right: -10%;
  top: -30px;
  height: 34px;
  background: linear-gradient(
    to bottom,
    transparent 0%,
    rgba(43, 77, 255, 0.05) 30%,
    rgba(43, 77, 255, 0.2) 60%,
    rgba(255, 255, 255, 0.5) 100%
  );
  will-change: transform, opacity;
  pointer-events: none;
  filter: blur(2px);
}

/* 来回扫描 + 淡入淡出：顶部淡入 → 底部停顿 → 淡出 → 顶部淡入 */
@keyframes scan-beam-sweep {
  0% {
    transform: translateY(-104px);
    opacity: 0;
  }
  5% {
    opacity: 1;
  }
  45% {
    transform: translateY(calc(100vh + 2px));
    opacity: 1;
  }
  55% {
    transform: translateY(calc(100vh + 2px));
    opacity: 1;
  }
  95% {
    opacity: 1;
  }
  100% {
    transform: translateY(-104px);
    opacity: 0;
  }
}

/* 扫描层淡入淡出过渡 */
.scan-fade-enter-active,
.scan-fade-leave-active {
  transition: opacity 0.4s ease;
}
.scan-fade-enter-from,
.scan-fade-leave-to {
  opacity: 0;
}

/* ── Step2 图框漫游扫描进度指示器 ───────────────────────────────────── */
.step2-scan-indicator {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  pointer-events: none;
}

.scan-indicator-content {
  background: rgba(255, 255, 255, 0.95);
  border: 1px solid rgba(43, 77, 255, 0.3);
  border-radius: 8px;
  padding: 10px 20px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1), 0 0 12px rgba(43, 77, 255, 0.12);
  min-width: 280px;
  max-width: 480px;
}

.scan-indicator-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #333;
  margin-bottom: 8px;
}

.scan-dot {
  width: 8px;
  height: 8px;
  background: #2B4DFF;
  border-radius: 50%;
  animation: scan-dot-pulse 1.2s ease-in-out infinite;
  flex-shrink: 0;
}

.scan-dot.waiting {
  background: #faad14;
  animation: scan-dot-blink 0.8s ease-in-out infinite;
}

@keyframes scan-dot-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

@keyframes scan-dot-pulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(43, 77, 255, 0.6);
  }
  50% {
    box-shadow: 0 0 0 6px rgba(43, 77, 255, 0);
  }
}

.scan-indicator-progress {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.scan-indicator-bar {
  height: 4px;
  background: #f0f0f0;
  border-radius: 2px;
  overflow: hidden;
}

.scan-indicator-fill {
  height: 100%;
  background: linear-gradient(90deg, #2B4DFF, #4A6FFF);
  border-radius: 2px;
  transition: width 0.5s ease-out;
}

.scan-indicator-text {
  font-size: 12px;
  color: #666;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 高亮遮罩淡入淡出 */
.highlight-fade-enter-active,
.highlight-fade-leave-active {
  transition: opacity 0.4s ease, transform 0.4s ease;
}
.highlight-fade-enter-from,
.highlight-fade-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-10px);
}

/* ── Step2 AI 取景器扫描框 ────────────────────────────────────────── */
.step2-viewfinder {
  position: absolute;
  inset: 60px 40px;
  pointer-events: none;
  z-index: 8;
  overflow: hidden;
}

/* 四角装饰 + 呼吸动画 */
.vf-corner {
  position: absolute;
  width: 20px;
  height: 20px;
  border-color: #2B4DFF;
  border-style: solid;
  border-width: 0;
  animation: vf-corner-breathe 2s ease-in-out infinite;
}

.vf-tl {
  top: 0;
  left: 0;
  border-top-width: 2px;
  border-left-width: 2px;
}

.vf-tr {
  top: 0;
  right: 0;
  border-top-width: 2px;
  border-right-width: 2px;
  animation-delay: 0.5s;
}

.vf-bl {
  bottom: 0;
  left: 0;
  border-bottom-width: 2px;
  border-left-width: 2px;
  animation-delay: 1s;
}

.vf-br {
  bottom: 0;
  right: 0;
  border-bottom-width: 2px;
  border-right-width: 2px;
  animation-delay: 1.5s;
}

/* 四角呼吸动效 */
@keyframes vf-corner-breathe {
  0%, 100% {
    opacity: 0.6;
    border-color: rgba(43, 77, 255, 0.5);
    box-shadow: 0 0 4px rgba(43, 77, 255, 0.2);
  }
  50% {
    opacity: 1;
    border-color: rgba(43, 77, 255, 1);
    box-shadow: 0 0 8px rgba(43, 77, 255, 0.6);
  }
}

/* 扫描区域 */
.vf-scan-area {
  position: absolute;
  inset: 20px;
  overflow: hidden;
}

/* 扫描光束：直接复用 .scan-beam */
.vf-scan-area .scan-beam {
  position: absolute;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(
    to bottom,
    transparent 0%,
    rgba(43, 77, 255, 0.3) 35%,
    rgba(43, 77, 255, 0.9) 45%,
    rgba(255, 255, 255, 1) 50%,
    rgba(43, 77, 255, 0.9) 55%,
    rgba(43, 77, 255, 0.3) 65%,
    transparent 100%
  );
  box-shadow:
    0 0 4px 1px rgba(43, 77, 255, 1),
    0 0 12px 3px rgba(43, 77, 255, 0.7),
    0 0 30px 8px rgba(43, 77, 255, 0.4),
    0 0 60px 16px rgba(43, 77, 255, 0.15);
  will-change: transform, opacity;
  animation: scan-beam-sweep 3s ease-in-out infinite;
}

/* 拖尾 */
.vf-scan-area .scan-beam::before {
  content: '';
  position: absolute;
  left: -20%;
  right: -20%;
  top: -100px;
  height: 104px;
  background:
    radial-gradient(
      ellipse 80% 100% at 50% 0%,
      rgba(43, 77, 255, 0.02) 0%,
      transparent 100%
    ),
    linear-gradient(
      to bottom,
      transparent 0%,
      transparent 15%,
      rgba(43, 77, 255, 0.01) 30%,
      rgba(43, 77, 255, 0.04) 50%,
      rgba(43, 77, 255, 0.08) 70%,
      rgba(43, 77, 255, 0.15) 85%,
      rgba(43, 77, 255, 0.3) 95%,
      rgba(255, 255, 255, 0.6) 100%
    );
  will-change: transform, opacity;
  pointer-events: none;
}

.vf-scan-area .scan-beam::after {
  content: '';
  position: absolute;
  left: -10%;
  right: -10%;
  top: -30px;
  height: 34px;
  background: linear-gradient(
    to bottom,
    transparent 0%,
    rgba(43, 77, 255, 0.05) 30%,
    rgba(43, 77, 255, 0.2) 60%,
    rgba(255, 255, 255, 0.5) 100%
  );
  will-change: transform, opacity;
  pointer-events: none;
  filter: blur(2px);
}

/* 取景器淡入淡出 */
.viewfinder-fade-enter-active,
.viewfinder-fade-leave-active {
  transition: opacity 0.5s ease;
}
.viewfinder-fade-enter-from,
.viewfinder-fade-leave-to {
  opacity: 0;
}
</style>
