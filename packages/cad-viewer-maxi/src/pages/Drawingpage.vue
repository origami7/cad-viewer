<template>
  <div class="drawing-page">
    <!-- 中间对话与进度侧边栏 -->
    <ChatSidebar
      :collapsed="sidebarCollapsed"
      :messages="messages"
      :task-progress="taskProgress"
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
import { initializeLocale } from '../locale'
import { store } from '../store'

// Props & Emits
const emit = defineEmits<{
  (e: 'back'): void
}>()

// State
const selectedMode = ref<AcEdOpenMode>(AcEdOpenMode.Write)
const sidebarCollapsed = ref(false)
const inputFile = ref<File | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

// Message types
interface ChatMessage {
  fileName?: string
  text: string
}

interface ProgressStep {
  title: string
  status: 'completed' | 'running' | 'pending'
  percentage?: number
  hint?: string
}

// State
const inputText = ref('')

// Messages & Progress
const messages = ref<ChatMessage[]>([])
const taskProgress = ref<ProgressStep[]>([])

// 进入页面时从 store 同步 inputText
const initializeFromStore = () => {
  if (store.inputText) {
    inputText.value = store.inputText
    // 自动将对话消息同步到 ChatSidebar
    messages.value.push({
      text: store.inputText
    })
    taskProgress.value = [
      { title: '完成任务理解', status: 'completed' },
      { title: '完成图纸预处理', status: 'completed' },
      { title: '图纸完整性校验中', status: 'running', percentage: 20, hint: '正在解析图纸结构...' },
      { title: '实体识别与提取', status: 'pending' },
      { title: '工程量计算', status: 'pending' }
    ]
    store.inputText = ''
    inputText.value = ''
  }
}
initializeFromStore()

// Timer refs for cleanup
let progressInterval: ReturnType<typeof setInterval> | null = null
let progressTimeout: ReturnType<typeof setTimeout> | null = null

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

const handleSend = () => {
  if (!inputText.value.trim()) {
    ElMessage.warning('请输入算量需求')
    return
  }

  // Add user message
  messages.value.push({
    fileName: inputFile.value?.name,
    text: inputText.value
  })

  // Simulate AI progress
  taskProgress.value = [
    { title: '完成任务理解', status: 'completed' },
    { title: '完成图纸预处理', status: 'completed' },
    { title: '图纸完整性校验中', status: 'running', percentage: 20, hint: '正在解析图纸结构...' },
    { title: '实体识别与提取', status: 'pending' },
    { title: '工程量计算', status: 'pending' }
  ]

  // Clear input
  store.inputText = ''
  inputText.value = ''
  inputFile.value = null
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }

  // Simulate progress updates
  simulateProgress()
}

const simulateProgress = () => {
  const steps: Array<{ title: string; status: 'completed' | 'running' | 'pending'; percentage?: number; hint?: string }> = [
    { title: '完成任务理解', status: 'completed' },
    { title: '完成图纸预处理', status: 'completed' },
    { title: '图纸完整性校验中', status: 'completed', hint: '图纸完整性校验完成' },
    { title: '实体识别与提取', status: 'running', percentage: 0, hint: '正在识别管道、阀门等实体...' }
  ]

  let stepIndex = 0
  progressInterval = setInterval(() => {
    if (stepIndex < steps.length) {
      taskProgress.value = [...steps.slice(0, stepIndex + 1)]
      stepIndex++
    } else {
      clearProgressInterval()
      progressTimeout = setTimeout(() => {
        taskProgress.value = [
          { title: '完成任务理解', status: 'completed' },
          { title: '完成图纸预处理', status: 'completed' },
          { title: '图纸完整性校验中', status: 'completed', hint: '图纸完整性校验完成' },
          { title: '实体识别与提取', status: 'completed', hint: '已识别 128 个实体' },
          { title: '工程量计算', status: 'completed', hint: '计算完成' }
        ]
      }, 1000)
    }
  }, 2000)
}

function clearProgressInterval() {
  if (progressInterval !== null) {
    clearInterval(progressInterval)
    progressInterval = null
  }
}

const handleBack = () => {
  emit('back')
}

onUnmounted(() => {
  clearProgressInterval()
  if (progressTimeout !== null) {
    clearTimeout(progressTimeout)
    progressTimeout = null
  }
})
</script>

<style scoped>
.drawing-page {
  height: 100vh;
  width: 100vw;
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
