<template>
  <div class="chat-sidebar" :class="{ 'chat-sidebar--dragging': isDragging }" :style="{ width: sidebarWidth + 'px' }">
    <!-- 全局透明遮罩层（拖拽时激活，防止 canvas 等元素吞噬事件） -->
    <div v-if="isDragging" class="resize-overlay" />

    <!-- 侧边栏顶部操作条 -->
    <div class="sidebar-header">
      <el-icon class="back-btn" @click="emit('back')">
        <Back />
      </el-icon>
    </div>

    <!-- 统一消息流 -->
    <div class="chat-content">
      <div class="chat-messages" ref="messagesContainerRef">
        <div
          v-for="(msg, index) in messages"
          :key="index"
        >
          <MessageBubble :msg="msg">
            <!-- AI 进度消息：总览表 + 日志流 -->
            <template v-if="msg.role === 'ai' && msg.isProgress && !msg.qtoCard && !msg.bimCard" #progress>
              <ProgressOverviewTable
                :rows="resolvedRows"
                :overall-percentage="overallPercentage"
                :eta-display="etaDisplay"
              />
              <LogStream
                :init-logs="initLogs"
                :step-log-groups="stepLogGroups"
                :expanded-steps="expandedSteps"
                @toggle-step="toggleStep"
              />
            </template>

            <!-- AI 工程量清单卡片 -->
            <template v-if="msg.role === 'ai' && msg.qtoCard" #qto-card>
              <QtoCard
                :title="msg.qtoCard!.title"
                :subtitle="msg.qtoCard!.subtitle"
                @click="emit('open-excel', msg.qtoCard!.excelUrl, msg.qtoCard!.title)"
              />
            </template>

            <!-- AI BIM 模型卡片 -->
            <template v-if="msg.role === 'ai' && msg.bimCard" #bim-card>
              <BimCard
                :title="msg.bimCard!.title"
                :subtitle="msg.bimCard!.subtitle"
                @click="handleOpenBim"
              />
            </template>

            <!-- AI text2sql 表格结果卡片 -->
            <template v-if="msg.role === 'ai' && msg.tableCard" #table-card>
              <TableCard
                :report-name="msg.tableCard!.reportName"
                :total="msg.tableCard!.total"
                @click="emit('open-table', msg.tableCard!)"
              />
            </template>

            <!-- AI 风险报告卡片 -->
            <template v-if="msg.role === 'ai' && msg.riskCard" #risk-card>
              <RiskCard
                :title="msg.riskCard!.title"
                :subtitle="msg.riskCard!.subtitle"
                @click="openRiskReport"
              />
            </template>
          </MessageBubble>
        </div>
      </div>

      <!-- 底部输入框 -->
      <div class="input-section">
        <QuickActionsCapsules
          :all-steps-completed="allStepsCompleted"
          :generating-bill="generatingBill"
          :generating-bim="generatingBim"
          @ai-fix="emit('ai-fix')"
          @export-bill="emit('export-bill')"
          @export-bim="emit('export-bim')"
          @open-ifc-viewer="emit('open-ifc-viewer')"
        />
        <ChatInputSection
          :model-value="inputText"
          :chat-mode="chatMode"
          :placeholder="placeholder"
          @update:model-value="emit('update:inputText', $event)"
          @update:chat-mode="emit('update:chatMode', $event)"
          @send="emit('send')"
        />
      </div>

      <!-- 拖拽手柄 -->
      <div
        class="resize-handle"
        @mousedown.prevent="onResizeStart"
      />
    </div>

    <!-- 风险报告弹窗（Teleport 到 body） -->
    <RiskReportModal
      v-if="riskModalVisible"
      :project-id="projectId"
      @close="riskModalVisible = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, reactive, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { Back } from '@element-plus/icons-vue'
import RiskReportModal from './RiskReportModal.vue'
import {
  ProgressOverviewTable,
  LogStream,
  QtoCard,
  BimCard,
  TableCard,
  RiskCard,
  MessageBubble,
  QuickActionsCapsules,
  ChatInputSection,
} from './chat-sidebar'
import type {
  ChatMessage,
  TableCardData,
  CalculationStep,
  StepStatus,
  SubTaskLog,
  LogGroup,
  ChatMode,
} from '@/types/chat-sidebar'

// ─── Props & Emits ───────────────────────────────────────────────────────────

const props = defineProps<{
  messages: ChatMessage[]
  steps: CalculationStep[]
  logs: SubTaskLog[]
  inputText: string
  chatMode: ChatMode
  generatingBill: boolean
  generatingBim: boolean
  bimUrl?: string | null
  placeholder?: string
  projectId: number
}>()

const emit = defineEmits<{
  'back': []
  'send': []
  'update:inputText': [value: string]
  'ai-fix': []
  'export-bill': []
  'export-bim': []
  'task-complete': []
  'update:chatMode': [mode: ChatMode]
  'open-excel': [url: string, title?: string]
  'open-bim': [payload: { projectId: number | null; ifcUrl: string | null }]
  'open-ifc-viewer': []
  'open-table': [card: TableCardData]
}>()

// ─── Fixed 5-step plan ───────────────────────────────────────────────────────

const STEP_DEFINITIONS: Omit<CalculationStep, 'percentage' | 'status' | 'startTime'>[] = [
  { id: 'drawing-pre',              name: '预处理',         timeWindow: 0, estimatedDuration: 20  },
  { id: 'drawing-split',            name: '图纸划分',       timeWindow: 0, estimatedDuration: 120 },
  { id: 'circuit_detection_node', name: '构件识别',       timeWindow: 0, estimatedDuration: 60  },
  { id: 'inference-property',       name: '属性规格推理',   timeWindow: 0, estimatedDuration: 120 },
  { id: 'other-component-complete', name: '其他构件生成',   timeWindow: 0, estimatedDuration: 120 },
]

// ─── Running 步骤进度动画 ────────────────────────────────────────────────────

const ANIM_TARGET = 90
let _rafId: number | null = null
const _simProgress = reactive<Record<string, number>>({})

function _tick() {
  const now = Date.now()
  let dirty = false
  resolvedRows.value.forEach((row) => {
    if (row.status === 'running' && row.startTime) {
      const elapsed = (now - row.startTime) / 1000
      const raw = Math.min((elapsed / row.estimatedDuration) * ANIM_TARGET, ANIM_TARGET)
      const prev = _simProgress[row.id] ?? 0
      if (Math.abs(raw - prev) > 0.1) {
        _simProgress[row.id] = raw
        dirty = true
      }
    }
  })
  if (dirty) {
    Object.assign(_simProgress, {})
  }
  _rafId = requestAnimationFrame(_tick)
}

onMounted(() => {
  _rafId = requestAnimationFrame(_tick)
})

onUnmounted(() => {
  if (_rafId !== null) cancelAnimationFrame(_rafId)
})

// ─── Overview table ─────────────────────────────────────────────────────────

const resolvedRows = computed(() =>
  STEP_DEFINITIONS.map((def) => {
    const live = props.steps.find((s) => s.id === def.id)
    const base = live ?? { ...def, percentage: 0, status: 'pending' as StepStatus }
    if (base.status === 'running') {
      return { ...base, percentage: Math.round(_simProgress[def.id] ?? 0) }
    }
    return base
  }),
)

const activeStepIndex = computed(() =>
  resolvedRows.value.findIndex((s) => s.status === 'running'),
)

const allStepsCompleted = computed(() =>
  resolvedRows.value.every((s) => s.status === 'completed'),
)

watch(allStepsCompleted, (done) => {
  if (done) emit('task-complete')
})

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

// ─── Log grouping ────────────────────────────────────────────────────────────

const initLogs = computed(() => props.logs.filter((l) => l.level === 0 && !l.stepId))

const stepLogGroups = computed((): LogGroup[] => {
  return resolvedRows.value
    .filter((row) => row.status !== 'pending')
    .map((row) => {
      const matched = props.logs
        .filter((l) => l.stepId === row.id && l.level === 2)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      return {
        id: row.id,
        name: row.name,
        status: row.status,
        logs: matched.slice(0, 1),
      }
    })
})

// ─── 展开状态管理 ────────────────────────────────────────────────────────────

const expandedSteps = reactive(new Set<number>())

function toggleStep(index: number) {
  if (expandedSteps.has(index)) expandedSteps.delete(index)
  else expandedSteps.add(index)
}

watch(
  () => props.steps.map((s) => s.status),
  (newStatuses, oldStatuses) => {
    if (!newStatuses) return
    newStatuses.forEach((status, idx) => {
      if (status === 'running') {
        expandedSteps.add(idx)
        if (idx > 0 && oldStatuses?.[idx - 1] === 'completed') {
          expandedSteps.delete(idx - 1)
        }
      }
      else if (status === 'completed') {
        expandedSteps.add(idx)
      }
      else if (status === 'failed') {
        expandedSteps.add(idx)
      }
    })
  },
  { deep: true },
)

// ─── 拖拽调整宽度 ───────────────────────────────────────────────────────────

import { useSidebarResize } from '@/composables/drawing-page'

const { width: sidebarWidth, isDragging, startResize: onResizeStart } = useSidebarResize({
  initial: 380,
  min: 300,
  max: 800,
})

// ─── 风险报告弹窗 ───────────────────────────────────────────────────────────

const riskModalVisible = ref(false)

function openRiskReport() {
  riskModalVisible.value = true
}

// ─── BIM 卡片 ───────────────────────────────────────────────────────────────

function handleOpenBim() {
  emit('open-bim', { projectId: null, ifcUrl: props.bimUrl ?? null })
}

// ─── 自动滚动 ───────────────────────────────────────────────────────────────

const messagesContainerRef = ref<HTMLElement | null>(null)

watch(
  () => props.messages.length,
  async () => {
    await nextTick()
    const el = messagesContainerRef.value
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    if (distanceFromBottom < 50) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    }
  },
)

watch(
  () => props.logs.length,
  async () => {
    await nextTick()
    const el = messagesContainerRef.value
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    if (distanceFromBottom < 50) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    }
  },
)
</script>

<style scoped>
/* ── 侧边栏基础 ─────────────────────────────────────────────────────────── */
.chat-sidebar {
  height: 100vh;
  background-color: #ffffff;
  border-right: 1px solid #e8e8e8;
  display: flex;
  flex-direction: column;
  z-index: 100;
  flex-shrink: 0;
  position: relative;
}

.chat-sidebar--dragging {
  transition: width 0s !important;
}

.resize-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  cursor: ew-resize;
  background: transparent;
  user-select: none;
}

.resize-handle {
  position: absolute;
  top: 0;
  right: -2px;
  width: 4px;
  height: 100%;
  cursor: ew-resize;
  z-index: 101;
  border-radius: 2px;
  transition: background-color 0.2s;
}

.resize-handle:hover {
  background-color: #3761ff;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 16px;
  border-bottom: 1px solid #f0f0f0;
  height: 32px;
  flex-shrink: 0;
}

.back-btn {
  font-size: 20px;
  color: #666;
  cursor: pointer;
  padding: 4px;
  transition: color 0.2s;
}
.back-btn:hover { color: #3761ff; }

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

.chat-messages::-webkit-scrollbar { display: none; }

/* ── 底部输入框 ─────────────────────────────────────────────────────────── */
.input-section {
  width: 100%;
  padding: 12px 16px 16px;
  flex-shrink: 0;
  box-sizing: border-box;
}
</style>
