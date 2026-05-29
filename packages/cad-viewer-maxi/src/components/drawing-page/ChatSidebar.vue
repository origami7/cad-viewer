<template>
  <div class="chat-sidebar" :class="{ 'chat-sidebar--dragging': isDragging }" :style="{ width: sidebarWidth + 'px' }">
    <div v-if="isDragging" class="resize-overlay" />

    <div class="sidebar-header">
      <el-icon class="back-btn" @click="emit('back')">
        <Back />
      </el-icon>
    </div>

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

      <div class="resize-handle" @mousedown.prevent="onResizeStart" />
    </div>

    <RiskReportModal
      v-if="riskModalVisible"
      :project-id="projectId"
      @close="riskModalVisible = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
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
import {
  useSidebarResize,
  useCalculationSteps,
  useLogGroups,
  useExpandedSteps,
} from '@/composables/drawing-page'
import type {
  ChatMessage,
  TableCardData,
  CalculationStep,
  SubTaskLog,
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

// ─── Composable: 拖拽宽度 ────────────────────────────────────────────────────

const { width: sidebarWidth, isDragging, startResize: onResizeStart } = useSidebarResize({
  initial: 380,
  min: 300,
  max: 800,
})

// ─── Composable: 步骤状态与进度动画 ─────────────────────────────────────────
// 解构到顶层，模板中 Vue 自动解包 ComputedRef

const {
  resolvedRows,
  overallPercentage,
  etaDisplay,
  allStepsCompleted,
} = useCalculationSteps(
  () => props.steps,
  () => emit('task-complete'),
)

// ─── Composable: 日志分组 ────────────────────────────────────────────────────

const { initLogs, stepLogGroups } = useLogGroups(
  () => resolvedRows.value,
  () => props.logs,
)

// ─── Composable: 展开状态 ────────────────────────────────────────────────────

const { expandedSteps, toggleStep } = useExpandedSteps(() => resolvedRows.value)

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

.input-section {
  width: 100%;
  padding: 12px 16px 16px;
  flex-shrink: 0;
  box-sizing: border-box;
}
</style>
