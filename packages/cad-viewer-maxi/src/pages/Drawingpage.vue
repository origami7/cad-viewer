<template>
  <div class="drawing-page">
    <!-- 中间对话与进度侧边栏 -->
    <ChatSidebar
      ref="chatSidebarRef"
      :collapsed="sidebarCollapsed"
      :messages="messages"
      :calculation-progress="calculationProgress"
      :input-text="inputText"
      :input-file="inputFile"
      @back="handleBack"
      @send="handleSend"
      @upload="handleUploadClick"
      @remove-file="handleRemoveFile"
      @update:input-text="inputText = $event"
      @canvas-ready="handleCanvasReady"
    />

    <!-- CAD Viewer -->
    <div :class="['drawing-main', { 'sidebar-collapsed': sidebarCollapsed }]">
      <MlCadViewer
        locale="en"
        :local-file="store.selectedFile ?? undefined"
        :mode="selectedMode"
        @create="onViewerCreate"
        base-url="https://cdn.jsdelivr.net/gh/mlightcad/cad-data@main/"
      />
      <!-- 隐藏的文件上传 input -->
      <input
        ref="fileInputRef"
        type="file"
        accept=".dwg,.dxf,.pdf"
        style="display: none"
        @change="handleFileChange"
      />
      <!-- 调试标注按钮 -->
      <div class="debug-annotation-bar">
        <el-button size="small" type="primary" @click="testAnnotations">
          测试标注
        </el-button>
        <el-button size="small" type="success" @click="zoomToMarkers">
          缩放到标注区
        </el-button>
        <el-button size="small" type="danger" @click="clearAnnotations">
          清除标注
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { AcApDocManager, AcEdCommandStack, AcEdOpenMode } from '@mlightcad/cad-simple-viewer'
import { MlCadViewer } from '@mlightcad/cad-viewer'
import { ElMessage } from 'element-plus'
import { onUnmounted, ref } from 'vue'

import { AcApQuitCmd } from '../commands'
import ChatSidebar from '../components/drawing-page/ChatSidebar.vue'
import type {
  CalculationProgress,
  CalculationStep,
  ChatMessage,
  StepStatus,
  SubTaskLog,
} from '../components/drawing-page/ChatSidebar.vue'
import type { CanvasDto } from '../api/project'
import {
  createBBox,
  clearAllBBoxes,
  createLine,
  clearAllLines,
  createLocationMarker,
  clearAllLocationMarkers,
} from '../composables/drawing-page'
import { getCanvas, getProjectDetails } from '../api/project'
import { initializeLocale } from '../locale'
import { store } from '../store'

// Props & Emits
const emit = defineEmits<{
  (e: 'back'): void
  (e: 'update:inputText', value: string): void
}>()

// State
const selectedMode = ref<AcEdOpenMode>(AcEdOpenMode.Write)
const sidebarCollapsed = ref(false)
const inputFile = ref<File | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const chatSidebarRef = ref<InstanceType<typeof ChatSidebar> | null>(null)

// State
const inputText = ref('')

// Messages & Calculation Progress
const messages = ref<ChatMessage[]>([])
const calculationProgress = ref<CalculationProgress>({ steps: [], logs: [] })

// Canvas list (populated after drawing-split completes)
const canvasList = ref<CanvasDto[]>([])

// ─── 轮询状态 ─────────────────────────────────────────────────────────────

const POLL_INTERVAL = 3000
const MAX_RETRIES = 3

let pollTimer: ReturnType<typeof setTimeout> | null = null
let retryCount = 0
let aborted = false

/** Fixed 5-step plan; rows appear even when not yet started */
const STEP_DEFINITIONS: Omit<CalculationStep, 'percentage' | 'status'>[] = [
  { id: 'drawing-pre',             name: '预处理',        timeWindow: 0, estimatedDuration: 20  },
  { id: 'drawing-split',            name: '图纸划分',      timeWindow: 0, estimatedDuration: 120 },
  { id: 'component-identify',       name: '构件识别',      timeWindow: 0, estimatedDuration: 60  },
  { id: 'inference-property',       name: '属性规格推理',  timeWindow: 0, estimatedDuration: 120 },
  { id: 'other-component-complete', name: '其他构件生成',  timeWindow: 0, estimatedDuration: 120 },
]

/** 后端 node 值直接映射为前端 step id（一一对应） */
const backendNodeToStepId: Record<string, string> = {
  'drawing-pre':            'drawing-pre',
  'drawing-split':          'drawing-split',
  'component-identify':     'component-identify',
  'inference-property':     'inference-property',
  'other-component-complete': 'other-component-complete',
}

/** 将后端状态字符串转为前端 StepStatus */
function backendStatusToStepStatus(backendStatus: string): StepStatus {
  switch (backendStatus) {
    case '1': return 'completed'
    case '2': return 'running'
    case '3': return 'failed'
    default:  return 'pending'
  }
}

/** 后端状态字符串转百分比 */
function backendStatusToPercentage(backendStatus: string): number {
  switch (backendStatus) {
    case '1': return 100
    case '2': return 0
    case '3': return 0
    default: return 0
  }
}

function startPolling(projectId: number) {
  abortPolling()
  aborted = false
  retryCount = 0
  _poll(projectId)
}

function abortPolling() {
  aborted = true
  if (pollTimer !== null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

async function _poll(projectId: number) {
  if (aborted) return

  try {
    const detail = await getProjectDetails(projectId)
    retryCount = 0

    // 将 detail.details 更新到 calculationProgress
    detail.details.forEach((d) => {
      const stepId = backendNodeToStepId[d.node] ?? d.node
      if (stepId) {
        chatSidebarRef.value?.updateProgress(
          stepId,
          backendStatusToPercentage(d.status),
          parseOtherMessage(d.other),
          backendStatusToStepStatus(d.status),
        )
      }
    })

    // 检查是否全部完成
    const mainSteps = STEP_DEFINITIONS.map((s) => s.id)
    const allMainDone = mainSteps.every((stepId) => {
      const found = detail.details.find((d) => backendNodeToStepId[d.node] === stepId)
      return found ? found.status === '1' : false
    })
    const hasFailed = detail.details.some((d) => d.status === '3')

    if (allMainDone) {
      ElMessage.success('算量流程已完成')
      abortPolling()
      return
    }

    if (hasFailed) {
      ElMessage.error('算量流程中有阶段失败，请查看详情')
      abortPolling()
      return
    }

    // 继续轮询
    _scheduleNext(projectId)
  }
  catch (err) {
    if (retryCount < MAX_RETRIES) {
      retryCount++
      _scheduleNext(projectId)
    }
    else {
      ElMessage.error('轮询失败次数过多，请检查网络或刷新重试')
      abortPolling()
    }
  }
}

function _scheduleNext(projectId: number) {
  if (aborted) return
  pollTimer = setTimeout(() => _poll(projectId), POLL_INTERVAL)
}

/** 从 other 字段（JSON 字符串）中提取人类可读消息 */
function parseOtherMessage(other: string | null): string | undefined {
  if (!other) return undefined
  try {
    const obj = JSON.parse(other) as Record<string, unknown>
    return Object.entries(obj)
      .map(([k, v]) => `${k}=${v}`)
      .join(', ')
  }
  catch {
    return other
  }
}

/** 初始化 / 重置 calculationProgress 为固定 5 步 */
function seedProgress() {
  const steps: CalculationStep[] = STEP_DEFINITIONS.map((def) => ({
    ...def,
    percentage: 0,
    status: 'pending' as StepStatus,
  }))
  const logs: SubTaskLog[] = [
    { title: '任务启动成功，正在解析用户需求...',  type: 'info',    level: 0, timestamp: new Date().toISOString() },
    { title: '已提交算量请求，等待后端处理...',    type: 'loading', level: 0, timestamp: new Date().toISOString() },
  ]
  calculationProgress.value = { steps, logs }
}

// 进入页面时从 store 同步 inputText
const initializeFromStore = () => {
  if (store.inputText && store.projectId !== null) {
    messages.value.push({ text: store.inputText })
    seedProgress()
    startPolling(store.projectId)
    // 清空 store 不再需要重新写回 inputText，input 保持空状态
    store.inputText = ''
  }
}
initializeFromStore()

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
  console.log('[DEBUG] CAD Viewer created. 点击「测试标注」按钮开始调试标注渲染。')
}

// ─── 调试标注按钮 ───────────────────────────────────────────────────────────
const testAnnotations = () => {
  const doc = AcApDocManager.instance.curDocument
  if (!doc) {
    ElMessage.warning('[DEBUG] No active document')
    return
  }

  clearAnnotations()

  const baseX = 10
  const baseY = 10
  const offset = 50

  // 1. LocationMarkers
  createLocationMarker({ x: baseX, y: baseY, color: '#FF0000', layerName: '$TEST_LOCATION_R' })
  createLocationMarker({ x: baseX + offset, y: baseY, color: '#00FF00', layerName: '$TEST_LOCATION_G' })
  createLocationMarker({ x: baseX + offset * 2, y: baseY, color: '#0000FF', layerName: '$TEST_LOCATION_B' })

  // 2. Lines
  createLine({ points: [{ x: baseX, y: baseY + offset }, { x: baseX + offset * 2, y: baseY + offset }], color: '#FF0000', layerName: '$TEST_LINE_R' })
  createLine({ points: [{ x: baseX, y: baseY + offset * 1.5 }, { x: baseX + offset * 2, y: baseY + offset * 1.5 }], color: '#00FF00', layerName: '$TEST_LINE_G' })
  createLine({ points: [{ x: baseX, y: baseY + offset * 2 }, { x: baseX + offset * 2, y: baseY + offset * 2 }], color: '#0000FF', layerName: '$TEST_LINE_B' })

  // 3. BBox
  createBBox({
    points: [
      { x: baseX + offset * 3, y: baseY },
      { x: baseX + offset * 5, y: baseY },
      { x: baseX + offset * 5, y: baseY + offset * 2 },
      { x: baseX + offset * 3, y: baseY + offset * 2 }
    ],
    color: '#FF0000',
    layerName: '$TEST_BBOX_R'
  })
  createBBox({
    points: [
      { x: baseX + offset * 6, y: baseY },
      { x: baseX + offset * 8, y: baseY },
      { x: baseX + offset * 8, y: baseY + offset * 2 },
      { x: baseX + offset * 6, y: baseY + offset * 2 }
    ],
    color: '#00FF00',
    layerName: '$TEST_BBOX_G'
  })
  createBBox({
    points: [
      { x: baseX + offset * 3, y: baseY + offset * 3 },
      { x: baseX + offset * 5, y: baseY + offset * 3 },
      { x: baseX + offset * 5, y: baseY + offset * 5 },
      { x: baseX + offset * 3, y: baseY + offset * 5 }
    ],
    color: '#0000FF',
    layerName: '$TEST_BBOX_B'
  })

  ElMessage.success('已创建 9 个调试标注（3 LocationMarker + 3 Line + 3 BBox）')
}

const zoomToMarkers = () => {
  try {
    const view = AcApDocManager.instance.curView
    const db = AcApDocManager.instance.curDocument.database
    if (!db) return

    // 优先使用文件实际范围；若为空则用标注区域
    if (!db.extents.isEmpty()) {
      const { AcGeBox2d } = (window as any).__mlightcad_data_model || {}
      if (typeof AcGeBox2d !== 'undefined') {
        const box = new AcGeBox2d()
        box.set({ x: db.extents.min.x, y: db.extents.min.y }, { x: db.extents.max.x, y: db.extents.max.y })
        view.zoomTo(box, 1.2)
        console.log('[DEBUG] zoomTo drawing extents')
      }
    }
    else {
      const { AcGeBox2d } = (window as any).__mlightcad_data_model || {}
      if (typeof AcGeBox2d !== 'undefined') {
        const box = new AcGeBox2d()
        box.set({ x: 0, y: 0 }, { x: 500, y: 400 })
        view.zoomTo(box, 1.2)
        console.log('[DEBUG] zoomTo fixed box (0,0)-(500,400)')
      }
    }
  }
  catch (e) {
    console.warn('[DEBUG] Auto-zoom failed:', e)
  }
}

const clearAnnotations = () => {
  clearAllLocationMarkers()
  clearAllLines()
  clearAllBBoxes()
  console.log('[DEBUG] All test annotations cleared.')
}
// ─────────────────────────────────────────────────────────────────────────────

// File handling
const handleUploadClick = () => {
  fileInputRef.value?.click()
}

const handleFileChange = (event: Event) => {
  const target = event.target as HTMLInputElement
  if (target.files && target.files.length > 0) {
    inputFile.value = target.files[0]
  }
}

const handleRemoveFile = () => {
  inputFile.value = null
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

function handleSend() {
  if (!inputText.value.trim()) {
    ElMessage.warning('请输入算量需求')
    return
  }

  messages.value.push({
    fileName: inputFile.value?.name,
    text: inputText.value,
  })

  seedProgress()

  // projectId 来自 createProject，由 App.vue 存入 store
  if (store.projectId !== null) {
    startPolling(store.projectId)
  }

  // Clear input — must emit so the v-model binding clears the el-input
  inputText.value = ''
  inputFile.value = null
  emit('update:inputText', '')
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

const handleBack = () => {
  emit('back')
}

async function handleCanvasReady() {
  if (store.projectId === null) return
  try {
    canvasList.value = await getCanvas(store.projectId)
    ElMessage.success(`已加载 ${canvasList.value.length} 张图纸`)
  }
  catch (err) {
    ElMessage.error((err as Error).message || '获取图纸列表失败')
  }
}

onUnmounted(() => {
  abortPolling()
})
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

/* 调试标注按钮 */
.debug-annotation-bar {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 100;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

/* 确保页脚也是绝对定位 */
.drawing-main :deep(.ml-cad-footer) {
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  width: 100% !important;
}
</style>
