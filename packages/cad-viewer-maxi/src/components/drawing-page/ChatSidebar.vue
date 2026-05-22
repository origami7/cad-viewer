<template>
  <div :class="['chat-sidebar', { collapsed: collapsed }]">
    <!-- 侧边栏顶部操作条 -->
    <div class="sidebar-header">
      <el-icon class="collapse-btn" @click="emit('back')">
        <Back />
      </el-icon>
    </div>

    <!-- 中间对话与进度流区域 -->
    <div v-if="!collapsed" class="chat-content">
      <div class="chat-messages">
        <!-- 用户消息气泡 -->
        <div v-for="(msg, index) in messages" :key="index" class="message-item user-message">
          <!-- 图纸文件标签 -->
          <div v-if="msg.fileName" class="file-tag">
            <el-icon><Document /></el-icon>
            <span>{{ msg.fileName }}</span>
          </div>
          <!-- 文本气泡 -->
          <div class="message-bubble user-bubble">
            {{ msg.text }}
          </div>
        </div>

        <!-- AI/系统任务进度 -->
        <div v-if="calculationProgress.steps.length > 0 || calculationProgress.logs.length > 0" class="message-item ai-message">
          <div class="progress-container">

            <!-- ── 常驻总览表 ─────────────────────────────────────────────── -->
            <div class="progress-overview">
              <div class="overview-header">
                <span class="overview-title">计量进程</span>
                <span class="overview-title">预计完成时间</span>
                <span class="overview-title">进度</span>
              </div>
              <div
                v-for="(row, index) in resolvedRows"
                :key="row.id"
                class="overview-row"
                :class="{
                  'overview-row--active': row.status === 'running',
                  'overview-row--done':   row.status === 'completed',
                }"
              >
                <!-- 计量进程 -->
                <div class="overview-cell overview-cell--name">
                  <span
                    v-if="row.status === 'completed'"
                    class="cell-check"
                  >
                    <el-icon><CircleCheck /></el-icon>
                  </span>
                  <span
                    v-else-if="row.status === 'running'"
                    class="cell-running-icon"
                  >
                    <el-icon class="is-loading"><Loading /></el-icon>
                  </span>
                  <span class="cell-step-num">{{ index + 1 }}</span>
                  <span class="cell-name">{{ row.name }}</span>
                </div>

                <!-- 预计完成时间 -->
                <div class="overview-cell overview-cell--eta">
                  <template v-if="row.status === 'completed'">已完成</template>
                  <template v-else-if="row.status === 'running'">
                    {{ row.percentage < 100 ? `预计 ${Math.ceil((100 - row.percentage) / 100 * row.estimatedDuration)}s` : '即将完成' }}
                  </template>
                  <template v-else>—</template>
                </div>

                <!-- 进度条 -->
                <div class="overview-cell overview-cell--progress">
                  <el-progress
                    :percentage="row.percentage"
                    :stroke-width="5"
                    :show-text="false"
                    :color="
                      row.status === 'completed'
                        ? '#52c41a'
                        : row.status === 'running'
                          ? '#3761ff'
                          : '#e8e8e8'
                    "
                    class="row-progress"
                  />
                  <span class="row-pct">{{ row.percentage }}%</span>
                </div>
              </div>

              <!-- 总体进度摘要行 -->
              <div class="overview-footer">
                <span class="footer-label">总体进度</span>
                <span class="footer-value footer-eta">预计剩余 {{ etaDisplay }}</span>
                <el-progress
                  :percentage="overallPercentage"
                  :stroke-width="6"
                  :show-text="false"
                  :color="overallPercentage === 100 ? '#52c41a' : '#3761ff'"
                  class="footer-progress"
                />
                <span class="footer-value footer-pct">{{ overallPercentage }}%</span>
              </div>
            </div>

            <!-- ── 动态日志流 ────────────────────────────────────────────── -->
            <div v-if="calculationProgress.logs.length > 0" class="log-stream">
              <div class="log-stream-header">
                <el-icon class="is-loading log-header-icon"><Loading /></el-icon>
                <span class="log-header-label">实时执行日志</span>
              </div>
              <div class="log-list">
                <div
                  v-for="(log, idx) in calculationProgress.logs"
                  :key="idx"
                  class="log-row"
                  :class="logRowClass(log.level)"
                >
                  <!-- success: green check -->
                  <el-icon
                    v-if="log.type === 'success'"
                    class="log-icon log-icon--success"
                  >
                    <CircleCheck />
                  </el-icon>
                  <!-- loading: spinning ring -->
                  <el-icon
                    v-else-if="log.type === 'loading'"
                    class="log-icon log-icon--loading"
                  >
                    <Loading />
                  </el-icon>
                  <!-- info: small dot -->
                  <span v-else class="log-dot" />

                  <span class="log-title">{{ log.title }}</span>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      <!-- 底部输入框 -->
      <div class="input-section">
        <div class="chat-input-wrapper">
          <!-- 已选择文件的标签 -->
          <div v-if="inputFile" class="file-tag-wrapper">
            <div class="file-tag">
              <div class="file-tag-left">
                <svg class="file-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                  <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
                <span class="file-name">{{ inputFile.name }}</span>
              </div>
              <button class="file-tag-close" @click="emit('remove-file')">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
            </div>
          </div>
          <el-input
            :model-value="inputText"
            type="textarea"
            :rows="3"
            placeholder="请输入你的工程算量需求..."
            resize="none"
            class="chat-input"
            @update:model-value="emit('update:inputText', $event)"
          />
          <div class="input-actions">
            <el-button type="default" class="upload-btn" @click="emit('upload')">
              <el-icon><Paperclip /></el-icon>
              上传图纸
            </el-button>
            <el-button type="primary" class="send-btn" @click="emit('send')">
              <el-icon><Promotion /></el-icon>
              发送
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Back, CircleCheck, Document, Paperclip, Promotion, Loading } from '@element-plus/icons-vue'

// ─── Message types ───────────────────────────────────────────────────────────

export interface ChatMessage {
  fileName?: string
  text: string
}

// ─── Calculation Step types ───────────────────────────────────────────────────

export type StepStatus = 'pending' | 'running' | 'completed' | 'failed'

export interface CalculationStep {
  id: string
  name: string
  /** ms, used for ETA calculation */
  timeWindow: number
  /** estimated duration in seconds */
  estimatedDuration: number
  /** 0–100 */
  percentage: number
  status: StepStatus
  /** start timestamp of this step (ms) */
  startTime?: number
}

export interface SubTaskLog {
  /** displayed title text */
  title: string
  /** determines icon and color style */
  type: 'success' | 'loading' | 'info'
  /** indent level: 0 = main section, 1 = sub-step, 2 = detail */
  level: 0 | 1 | 2
  /** ISO timestamp */
  timestamp: string
}

export interface CalculationProgress {
  steps: CalculationStep[]
  logs: SubTaskLog[]
}

// ─── Props & Emits ───────────────────────────────────────────────────────────

const props = defineProps<{
  collapsed?: boolean
  messages: ChatMessage[]
  /** calculation steps & logs, managed by the parent; use `updateProgress` to push updates */
  calculationProgress: CalculationProgress
  inputText: string
  inputFile: File | null
}>()

const emit = defineEmits<{
  'back': []
  'send': []
  'upload': []
  'remove-file': []
  'update:inputText': [value: string]
  /** emitted by `updateProgress` so the parent can keep `calculationProgress` in sync */
  'update:calculation-progress': [value: CalculationProgress]
  /** emitted when drawing-split step completes — parent should call getCanvas */
  'canvas-ready': []
}>()

// ─── Overview table: first 6 rows always rendered ────────────────────────────

/** Fixed 5-step plan; rows appear even when not yet started */
const STEP_DEFINITIONS: Omit<CalculationStep, 'percentage' | 'status' | 'startTime'>[] = [
  { id: 'drawing-pre',             name: '预处理',        timeWindow: 0, estimatedDuration: 20  },
  { id: 'drawing-split',            name: '图纸划分',      timeWindow: 0, estimatedDuration: 120 },
  { id: 'component-identify',      name: '构件识别',      timeWindow: 0, estimatedDuration: 60  },
  { id: 'inference-property',      name: '属性规格推理',  timeWindow: 0, estimatedDuration: 120 },
  { id: 'other-component-complete',name: '其他构件生成',  timeWindow: 0, estimatedDuration: 120 },
]

/** Resolved rows: real data when present, fixed plan when not */
const resolvedRows = computed(() =>
  STEP_DEFINITIONS.map((def) => {
    const live = props.calculationProgress.steps.find((s) => s.id === def.id)
    return live ?? { ...def, percentage: 0, status: 'pending' as StepStatus }
  }),
)

/** Index of the currently-running step (-1 if none) */
const activeStepIndex = computed(() =>
  resolvedRows.value.findIndex((s) => s.status === 'running'),
)

/** Overall weighted progress (0–100) */
const overallPercentage = computed(() => {
  const rows = resolvedRows.value
  if (rows.length === 0) return 0
  const total = rows.reduce((sum, r) => sum + r.estimatedDuration, 0)
  if (total === 0) return 0
  const done = rows.reduce(
    (sum, r) => sum + (r.percentage / 100) * r.estimatedDuration,
    0,
  )
  return Math.round((done / total) * 100)
})

/** Estimated remaining seconds */
const etaSeconds = computed(() => {
  const rows = resolvedRows.value
  const active = rows[activeStepIndex.value]
  if (!active) return 0
  const remaining = rows.slice(activeStepIndex.value).reduce(
    (sum, r) =>
      sum + (r.status === 'completed' ? 0 : ((100 - r.percentage) / 100) * r.estimatedDuration),
    0,
  )
  return Math.max(0, Math.ceil(remaining))
})

const etaDisplay = computed(() => {
  const s = etaSeconds.value
  if (s === 0) return '—'
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const rem = s % 60
  return rem > 0 ? `约${m}分${rem}秒` : `约${m}分钟`
})

// ─── Live log stream ─────────────────────────────────────────────────────────

const logRowClass = (level: SubTaskLog['level']) => {
  switch (level) {
    case 0: return 'log-row--main'
    case 1: return 'log-row--sub'
    default: return 'log-row--detail'
  }
}

// ─── Public update method (WebSocket / SSE integration point) ───────────────

/**
 * Call this to push incremental updates from a WebSocket or SSE stream.
 *
 * @param stepId   - matches CalculationStep.id
 * @param percentage - 0–100
 * @param subTaskMessage - optional message appended as a level-2 log entry
 * @param status   - overrides status inference; omit to auto-detect from percentage
 */
function updateProgress(
  stepId: string,
  percentage: number,
  subTaskMessage?: string,
  status?: StepStatus,
) {
  const steps = [...props.calculationProgress.steps]
  const idx = steps.findIndex((s) => s.id === stepId)

  const inferred: StepStatus =
    status ?? (percentage >= 100 ? 'completed' : percentage > 0 ? 'running' : 'pending')

  const entry: CalculationStep = {
    id: stepId,
    name: stepId,
    timeWindow: 0,
    estimatedDuration: 20,
    percentage,
    status: inferred,
    startTime: inferred === 'running' && idx === -1 ? Date.now() : undefined,
  }

  if (idx >= 0) {
    steps[idx] = entry
  } else {
    steps.push(entry)
  }

  const logs = [...props.calculationProgress.logs]

  if (subTaskMessage) {
    logs.push({
      title: subTaskMessage,
      type: percentage >= 100 ? 'success' : 'loading',
      level: 2,
      timestamp: new Date().toISOString(),
    })
  }

  // expose to parent via a dedicated event
  emit('update:calculation-progress', { steps, logs } as CalculationProgress)

  // notify parent when drawing-split completes — trigger getCanvas
  if (stepId === 'drawing-split' && inferred === 'completed') {
    emit('canvas-ready')
  }
}

// ─── Expose public API to parent ─────────────────────────────────────────────
defineExpose({ updateProgress })
</script>

<style scoped>
/* 左侧侧边栏 */
.chat-sidebar {
  width: 380px;
  height: 100vh;
  background-color: #ffffff;
  border-right: 1px solid #e8e8e8;
  display: flex;
  flex-direction: column;
  transition: width 0.3s ease;
  z-index: 100;
  flex-shrink: 0;
}

.chat-sidebar.collapsed {
  width: 56px;
}

/* 侧边栏顶部操作条 */
.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 16px;
  border-bottom: 1px solid #f0f0f0;
  height: 32px;
  flex-shrink: 0;
}

.collapse-btn {
  font-size: 20px;
  color: #666;
  cursor: pointer;
  padding: 4px;
  transition: color 0.2s;
}

.collapse-btn:hover {
  color: #3761ff;
}

/* 中间对话与进度区域 */
.chat-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0;
}

.chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 用户消息 */
.message-item.user-message {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}

.file-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background-color: #f0f5ff;
  border: 1px solid #d9e4ff;
  border-radius: 8px;
  font-size: 13px;
  color: #3761ff;
}

.file-tag .el-icon {
  font-size: 14px;
}

.message-bubble.user-bubble {
  max-width: 85%;
  padding: 12px 16px;
  background-color: #3761ff;
  color: #ffffff;
  border-radius: 12px 12px 4px 12px;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}

/* AI/系统进度 */
.message-item.ai-message {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.progress-container {
  max-width: 100%;
  padding: 10px 8px;
  background-color: #fafafa;
  border-radius: 12px;
}

.progress-container :deep(.el-timeline),
.progress-container :deep(.el-timeline-item__node),
.progress-container :deep(.el-timeline-item__tail) {
  display: none;
}

.progress-step {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* ── 常驻总览表 ──────────────────────────────────────────────────────────── */
.progress-overview {
  border: 1px solid #e8e8e8;
  border-radius: 10px;
  overflow: hidden;
  margin-bottom: 12px;
}

.overview-header {
  display: grid;
  grid-template-columns: 1fr 72px 88px;
  gap: 4px;
  padding: 6px 8px;
  background: linear-gradient(135deg, #e8f1ff 0%, #dbeafe 100%);
  border-bottom: 1px solid #d0e4ff;
}

.overview-title {
  font-size: 12px;
  font-weight: 600;
  color: #3761ff;
  letter-spacing: 0.3px;
}

.overview-row {
  display: grid;
  grid-template-columns: 1fr 72px 88px;
  gap: 4px;
  align-items: center;
  padding: 6px 8px;
  border-bottom: 1px solid #f0f0f0;
  transition: background 0.2s;
  overflow: hidden;
}

.overview-row:last-of-type {
  border-bottom: none;
}

.overview-row--active {
  background: #f0f5ff;
}

.overview-row--done .cell-name {
  color: #52c41a;
}

.overview-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #333;
}

.overview-cell--name {
  gap: 6px;
  font-weight: 500;
}

.cell-step-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #e8e8e8;
  color: #666;
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}

.overview-row--active .cell-step-num {
  background: #3761ff;
  color: #fff;
}

.overview-row--done .cell-step-num {
  background: #52c41a;
  color: #fff;
}

.cell-check .el-icon {
  color: #52c41a;
  font-size: 16px;
}

.cell-running-icon .el-icon {
  color: #3761ff;
  font-size: 16px;
}

.cell-name {
  font-size: 12px;
  color: #333;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.overview-cell--eta {
  font-size: 11px;
  color: #666;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: center;
}

.overview-cell--progress {
  gap: 8px;
}

.row-progress {
  flex: 1;
}

.row-pct {
  font-size: 11px;
  font-weight: 600;
  color: #3761ff;
  width: 32px;
  text-align: right;
  flex-shrink: 0;
}

.overview-row--done .row-pct {
  color: #52c41a;
}

/* 总体进度摘要行 */
.overview-footer {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: #fafafa;
  border-top: 1px solid #e8e8e8;
}

.footer-label {
  font-size: 12px;
  font-weight: 600;
  color: #333;
  white-space: nowrap;
}

.footer-eta {
  font-size: 12px;
  color: #999;
  white-space: nowrap;
  min-width: 90px;
}

.footer-progress {
  flex: 1;
}

.footer-pct {
  font-size: 13px;
  font-weight: 700;
  color: #3761ff;
  width: 40px;
  text-align: right;
  flex-shrink: 0;
}

/* ── 动态日志流 ────────────────────────────────────────────────────────────── */
.log-stream {
  border: 1px solid #e8e8e8;
  border-radius: 10px;
  overflow: hidden;
}

.log-stream-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: linear-gradient(135deg, #f0fff4 0%, #e8faf0 100%);
  border-bottom: 1px solid #c8eacc;
}

.log-header-icon {
  color: #52c41a;
  font-size: 14px;
}

.log-header-label {
  font-size: 12px;
  font-weight: 600;
  color: #389e0d;
  letter-spacing: 0.3px;
}

.log-list {
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
}

/* log level indent */
.log-row--main {
  padding-left: 0;
}
.log-row--sub {
  padding-left: 16px;
}
.log-row--detail {
  padding-left: 32px;
}

.log-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  line-height: 1.5;
}

.log-icon--success {
  color: #52c41a;
  font-size: 14px;
  flex-shrink: 0;
}

.log-icon--loading {
  color: #3761ff;
  font-size: 14px;
  flex-shrink: 0;
}

.log-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #52c41a;
  flex-shrink: 0;
}

.log-title {
  color: #333;
  word-break: break-all;
}

.log-row--detail .log-title {
  color: #888;
  font-size: 12px;
}

/* ── 动态日志流滚动条美化 ─────────────────────────────────────────────────── */
.log-list::-webkit-scrollbar {
  width: 4px;
}
.log-list::-webkit-scrollbar-track {
  background: transparent;
}
.log-list::-webkit-scrollbar-thumb {
  background: #d9d9d9;
  border-radius: 4px;
}

/* 底部输入框 */
.input-section {
  width: 100%;
  padding: 12px 16px 16px;
  flex-shrink: 0;
  box-sizing: border-box;
}

.file-tag-wrapper {
  margin-bottom: 12px;
}

.file-tag {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  max-width: 100%;
  height: 36px;
  padding: 0 12px 0 10px;
  background-color: #F6F8FA;
  border: 1px solid #E2E8F0;
  border-radius: 9999px;
}

.file-tag-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.file-icon {
  color: #3761ff;
  flex-shrink: 0;
}

.file-name {
  font-size: 14px;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 200px;
}

.file-tag-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  background: transparent;
  color: #999;
  cursor: pointer;
  border-radius: 50%;
  transition: all 0.2s;
  padding: 0;
  margin-left: 8px;
}

.file-tag-close:hover {
  background-color: #f0f0f0;
  color: #666;
}

.chat-input-wrapper {
  background-color: #ffffff;
  border-radius: 12px;
  padding: 16px;
  border: 1px solid #e8e8e8;
}

.chat-input :deep(.el-textarea) {
  border: none;
}

.chat-input :deep(.el-textarea__inner) {
  border: none !important;
  padding: 8px 12px;
  font-size: 15px;
  line-height: 1.6;
  background: transparent;
  box-shadow: none !important;
  color: #1a1a1a;
}

.chat-input :deep(.el-textarea__inner:focus) {
  box-shadow: none !important;
  border: none !important;
}

.input-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-top: 12px;
  border-top: 1px solid #f0f0f0;
}

.upload-btn {
  color: #666;
  border: none;
  background: transparent;
  padding: 8px 12px;
  font-size: 14px;
  transition: all 0.2s ease;
}

.upload-btn:hover {
  color: #3761ff;
  background: #f0f5ff;
}

.upload-btn:active {
  transform: translateY(0);
}

.send-btn {
  padding: 10px 24px;
  font-size: 15px;
  border-radius: 12px;
  background: #3761ff;
  transition: all 0.2s ease;
}

.send-btn:hover {
  background: #2b4dff;
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(55, 97, 255, 0.35);
}

.send-btn:active {
  transform: translateY(0);
  box-shadow: 0 2px 6px rgba(55, 97, 255, 0.25);
}

.send-btn .el-icon {
  margin-right: 6px;
}
</style>
