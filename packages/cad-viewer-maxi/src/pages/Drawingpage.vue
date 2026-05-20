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
    />

    <!-- CAD Viewer -->
    <div :class="['drawing-main', { 'sidebar-collapsed': sidebarCollapsed }]">
      <MlCadViewer
        locale="en"
        :local-file="store.selectedFile ?? undefined"
        :mode="selectedMode"
        @create="initialize"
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
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  AcApDocManager,
  AcEdCommandStack,
  AcEdOpenMode
} from '@mlightcad/cad-simple-viewer'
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
import { getProjectDetails } from '../api/project'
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

// ─── 轮询状态 ─────────────────────────────────────────────────────────────

const POLL_INTERVAL = 3000
const MAX_RETRIES = 3

let pollTimer: ReturnType<typeof setTimeout> | null = null
let retryCount = 0
let aborted = false

/** 固定 6 步计划（行始终渲染，后端 detail 来了再更新状态） */
const STEP_DEFINITIONS: Omit<CalculationStep, 'percentage' | 'status'>[] = [
  { id: 'drawing-pre',          name: '预处理',       timeWindow: 0, estimatedDuration: 20  },
  { id: 'validata',             name: '图纸校验',     timeWindow: 0, estimatedDuration: 60  },
  { id: 'drawing-division',    name: '图纸划分',     timeWindow: 0, estimatedDuration: 120 },
  { id: 'quantity-calculation',name: '工程算量',     timeWindow: 0, estimatedDuration: 180 },
  { id: 'attribute-infer',     name: '属性规格推理', timeWindow: 0, estimatedDuration: 120 },
  { id: 'component-generate',  name: '其他构件生成',timeWindow: 0, estimatedDuration: 120 },
]

/** 将后端 node 值映射为前端 step id */
const backendNodeToStepId: Record<string, string> = {
  'start':                'drawing-pre',
  'drawing-pre':         'drawing-pre',
  'validata':            'validata',
  'drawing-division':    'drawing-division',
  'quantity-calculation': 'quantity-calculation',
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
      chatSidebarRef.value?.updateProgress(
        stepId,
        d.status === 'completed' ? 100 : 0,
        parseOtherMessage(d.other),
        d.status,
      )
    })

    // 检查是否全部完成
    const allDone = detail.details.every((d) => d.status === 'completed')
    const hasFailed = detail.details.some((d) => d.status === 'failed')

    if (allDone) {
      chatSidebarRef.value?.updateProgress(
        'component-generate',
        100,
        '全部阶段完成',
        'completed',
      )
      ElMessage.success('工程算量全部阶段完成')
      return
    }

    if (hasFailed) {
      ElMessage.error('算量流程中有阶段失败，请查看详情')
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

/** 初始化 / 重置 calculationProgress 为固定 6 步 */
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
const initialize = () => {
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
}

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

/* 确保页脚也是绝对定位 */
.drawing-main :deep(.ml-cad-footer) {
  position: absolute !important;
  left: 0 !important;
  right: 0 !important;
  bottom: 0 !important;
  width: 100% !important;
}
</style>
