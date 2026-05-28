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
          :class="['message-item', `message-item--${msg.role}`]"
        >

          <!-- ── 用户消息 ──────────────────────────────────────────────── -->
          <template v-if="msg.role === 'user'">
            <div v-if="msg.fileName" class="file-tag">
              <el-icon><Document /></el-icon>
              <span>{{ msg.fileName }}</span>
            </div>
            <div class="message-bubble user-bubble">
              {{ msg.text }}
            </div>
          </template>

          <!-- ── AI 进度消息 ───────────────────────────────────────────── -->
          <template v-else-if="msg.role === 'ai' && msg.isProgress && !msg.qtoCard && !msg.bimCard">
            <!-- 引导文案 -->
            <div class="message-bubble ai-bubble">
              {{ msg.text || '正在进行工程量计算，请稍候...' }}
            </div>

            <!-- 常驻总览表 -->
            <div class="progress-overview">
              <div class="overview-header">
                <span class="overview-title">计量进程</span>
                <span class="overview-title">预计完成时间</span>
                <span class="overview-title">进度</span>
              </div>
              <div
                v-for="row in resolvedRows"
                :key="row.id"
                class="overview-row"
                :class="{
                  'overview-row--active': row.status === 'running',
                  'overview-row--done':   row.status === 'completed',
                }"
              >
                <!-- 计量进程 -->
                <div class="overview-cell overview-cell--name">
                  <span v-if="row.status === 'completed'" class="cell-check">
                    <el-icon><CircleCheck /></el-icon>
                  </span>
                  <span class="cell-name">{{ row.name }}</span>
                </div>

                <!-- 预计完成时间 -->
                <div class="overview-cell overview-cell--eta">
                  <template v-if="row.status === 'completed'">已完成</template>
                  <template v-else-if="row.status === 'running'">
                    {{ row.percentage < 100
                      ? `预计 ${Math.ceil((100 - row.percentage) / 100 * row.estimatedDuration)}s`
                      : '即将完成' }}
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

            <!-- ── 实时日志：可折叠层级列表 ──────────────────────────────── -->
            <div class="log-stream">
              <!-- 初始化日志（独立展示，不属于任何步骤） -->
              <div
                v-for="(log, idx) in initLogs"
                :key="`init-${idx}`"
                class="log-init-row"
              >
                <el-icon
                  v-if="log.type === 'success'"
                  class="log-icon log-icon--success"
                >
                  <CircleCheck />
                </el-icon>
                <el-icon
                  v-else-if="log.type === 'loading'"
                  class="log-icon log-icon--loading is-loading"
                >
                  <Loading />
                </el-icon>
                <el-icon
                  v-else-if="log.type === 'error'"
                  class="log-icon log-icon--error"
                >
                  <CircleClose />
                </el-icon>
                <span v-else class="log-dot" />
                <span class="log-init-text">{{ log.title }}</span>
              </div>

              <!-- 步骤日志组（每个步骤一个可折叠面板） -->
              <div
                v-for="(group, gIdx) in stepLogGroups"
                :key="group.id"
                class="log-step-group"
              >
                <!-- 步骤头部（可点击展开/折叠） -->
                <div
                  class="log-step-header"
                  :class="`log-step-header--${group.status}`"
                  @click="toggleStep(gIdx)"
                >
                  <!-- 状态图标 -->
                  <el-icon
                    v-if="group.status === 'completed'"
                    class="step-icon step-icon--success"
                  >
                    <CircleCheck />
                  </el-icon>
                  <el-icon
                    v-else-if="group.status === 'running'"
                    class="step-icon step-icon--running is-loading"
                  >
                    <Loading />
                  </el-icon>
                  <el-icon
                    v-else-if="group.status === 'failed'"
                    class="step-icon step-icon--failed"
                  >
                    <CircleClose />
                  </el-icon>
                  <span v-else class="step-icon step-icon--pending" />

                  <!-- 步骤名称 -->
                  <span class="step-name">{{ group.name }}</span>

                  <!-- 展开箭头 -->
                  <el-icon
                    class="step-arrow"
                    :class="{ 'step-arrow--open': expandedSteps.has(gIdx) }"
                  >
                    <ArrowRight />
                  </el-icon>
                </div>

                <!-- 步骤详情（可折叠内容） -->
                <div
                  v-if="group.logs.length > 0"
                  class="log-step-body"
                  :class="{ 'log-step-body--visible': expandedSteps.has(gIdx) }"
                >
                  <div
                    v-for="(log, lIdx) in group.logs"
                    :key="`${gIdx}-${lIdx}`"
                    class="log-detail-row"
                  >
                    <el-icon
                      v-if="log.type === 'success'"
                      class="log-icon log-icon--success"
                    >
                      <CircleCheck />
                    </el-icon>
                    <span v-if="log.type === 'success'" class="log-detail-text">{{ log.title }}</span>
                    <el-icon
                      v-else-if="log.type === 'error'"
                      class="log-icon log-icon--error"
                    >
                      <CircleClose />
                    </el-icon>
                    <span
                      v-else-if="log.type === 'loading'"
                      class="log-detail-text log-detail-text--loading"
                    >{{ log.title }}</span>
                    <span v-else class="log-detail-text">{{ log.title }}</span>
                  </div>
                </div>
              </div>

            </div>
          </template>

          <!-- ── AI 工程量清单卡片 ─────────────────────────────────────────── -->
          <template v-else-if="msg.role === 'ai' && msg.qtoCard">
            <div
              class="qto-card"
              @click="emit('open-excel', msg.qtoCard!.excelUrl, msg.qtoCard!.title)"
            >
              <div class="qto-card__icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke-linecap="round" stroke-linejoin="round"/>
                  <polyline points="14,2 14,8 20,8" stroke-linecap="round" stroke-linejoin="round"/>
                  <line x1="8" y1="13" x2="16" y2="13" stroke-linecap="round"/>
                  <line x1="8" y1="17" x2="16" y2="17" stroke-linecap="round"/>
                </svg>
              </div>
              <div class="qto-card__body">
                <div class="qto-card__title">{{ msg.qtoCard.title }}</div>
                <div v-if="msg.qtoCard.subtitle" class="qto-card__subtitle">
                  {{ msg.qtoCard.subtitle }}
                </div>
              </div>
              <div class="qto-card__arrow">
                <el-icon><ArrowRight /></el-icon>
              </div>
            </div>
          </template>

          <!-- ── AI BIM 模型卡片 ─────────────────────────────────────────── -->
          <template v-else-if="msg.role === 'ai' && msg.bimCard">
            <div class="bim-card" @click="handleOpenBim">
              <div class="bim-card__icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" stroke-linecap="round" stroke-linejoin="round"/>
                  <polyline points="3.27,6.96 12,12.01 20.73,6.96" stroke-linecap="round" stroke-linejoin="round"/>
                  <line x1="12" y1="22.08" x2="12" y2="12" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </div>
              <div class="bim-card__body">
                <div class="bim-card__title">{{ msg.bimCard.title }}</div>
                <div v-if="msg.bimCard.subtitle" class="bim-card__subtitle">
                  {{ msg.bimCard.subtitle }}
                </div>
              </div>
              <div class="bim-card__arrow">
                <el-icon><ArrowRight /></el-icon>
              </div>
            </div>
          </template>

          <!-- ── AI text2sql 表格结果卡片 ─────────────────────────────────── -->
          <template v-else-if="msg.role === 'ai' && msg.tableCard">
            <div class="table-card" @click="emit('open-table', msg.tableCard!)">
              <div class="table-card__icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" stroke-linecap="round" stroke-linejoin="round"/>
                  <line x1="3" y1="9" x2="21" y2="9" stroke-linecap="round" stroke-linejoin="round"/>
                  <line x1="3" y1="15" x2="21" y2="15" stroke-linecap="round" stroke-linejoin="round"/>
                  <line x1="9" y1="3" x2="9" y2="21" stroke-linecap="round" stroke-linejoin="round"/>
                  <line x1="15" y1="3" x2="15" y2="21" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </div>
              <div class="table-card__body">
                <div class="table-card__title">{{ msg.tableCard.reportName }}</div>
                <div class="table-card__subtitle">
                  共 {{ msg.tableCard.total }} 条记录
                </div>
              </div>
              <div class="table-card__arrow">
                <el-icon><ArrowRight /></el-icon>
              </div>
            </div>
          </template>

          <!-- ── AI 普通文字消息 ───────────────────────────────────────── -->
          <template v-else-if="msg.role === 'ai' && !msg.isProgress && !msg.qtoCard && !msg.bimCard && !msg.riskCard">
            <div class="message-bubble ai-bubble">
              {{ msg.text }}
            </div>
          </template>

          <!-- ── AI 风险报告卡片 ──────────────────────────────────────── -->
          <template v-else-if="msg.role === 'ai' && msg.riskCard">
            <div class="risk-card" @click="openRiskReport">
              <div class="risk-card__icon">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke-linecap="round" stroke-linejoin="round"/>
                  <line x1="12" y1="9" x2="12" y2="13" stroke-linecap="round" stroke-linejoin="round"/>
                  <line x1="12" y1="17" x2="12.01" y2="17" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </div>
              <div class="risk-card__body">
                <div class="risk-card__title">{{ msg.riskCard.title }}</div>
                <div v-if="msg.riskCard.subtitle" class="risk-card__subtitle">
                  {{ msg.riskCard.subtitle }}
                </div>
              </div>
              <div class="risk-card__arrow">
                <el-icon><ArrowRight /></el-icon>
              </div>
            </div>
          </template>

          <!-- ── AI 图纸问答结果 ───────────────────────────────────────── -->
          <template v-else-if="msg.role === 'ai' && msg.qaAnswer">
            <div class="qa-answer-card">
              <div class="qa-answer__question">{{ msg.qaAnswer.question }}</div>
              <div class="qa-answer__answer">{{ msg.qaAnswer.answer }}</div>
              <div v-if="msg.qaAnswer.sources.length > 0" class="qa-answer__sources">
                <div class="qa-sources-title">引用来源</div>
                <div
                  v-for="(src, idx) in msg.qaAnswer.sources"
                  :key="idx"
                  class="qa-source-item"
                >
                  <span class="qa-source-id">{{ idx + 1 }}.</span>
                  <span class="qa-source-text">{{ src.text }}</span>
                </div>
              </div>
            </div>
          </template>

          <!-- ── AI 普通文字消息 ───────────────────────────────────────── -->
          <template v-else-if="msg.role === 'ai' && !msg.isProgress && !msg.qtoCard && !msg.bimCard && !msg.riskCard && !msg.qaAnswer">
            <div class="message-bubble ai-bubble">
              {{ msg.text }}
            </div>
          </template>

        </div>
      </div>

      <!-- 底部输入框 -->
      <div class="input-section">
        <div class="quick-actions-capsules">
          <button class="capsule-btn" :disabled="!allStepsCompleted" @click="emit('ai-fix')">
            <span>AI识别修改提示</span>
            <el-icon><ArrowRight /></el-icon>
          </button>
          <button
            class="capsule-btn"
            :disabled="!allStepsCompleted || generatingBill"
            @click="emit('export-bill')"
          >
            <span>{{ generatingBill ? '正在生成工程量清单...' : '生成工程量清单' }}</span>
            <el-icon v-if="!generatingBill"><ArrowRight /></el-icon>
            <el-icon v-else class="is-loading"><Loading /></el-icon>
          </button>
          <button
            class="capsule-btn capsule-btn--bim"
            :disabled="!allStepsCompleted || generatingBim"
            @click="emit('export-bim')"
          >
            <span>{{ generatingBim ? '正在生成BIM模型...' : '生成BIM模型' }}</span>
            <el-icon v-if="!generatingBim"><ArrowRight /></el-icon>
            <el-icon v-else class="is-loading"><Loading /></el-icon>
          </button>
          <button
            class="capsule-btn capsule-btn--ifc"
            :disabled="!allStepsCompleted"
            @click="emit('open-ifc-viewer')"
          >
            <span>三维模型查看</span>
            <el-icon><ArrowRight /></el-icon>
          </button>
        </div>
        <div class="chat-input-wrapper">
          <div class="mode-toggle-bar">
            <span class="mode-toggle-label">模式</span>
            <div class="mode-toggle-group">
              <button
                class="mode-toggle-btn"
                :class="{ 'mode-toggle-btn--active': chatMode === 'text2sql' }"
                @click="chatMode !== 'text2sql' && switchChatMode()"
              >text2sql</button>
              <button
                class="mode-toggle-btn"
                :class="{ 'mode-toggle-btn--active': chatMode === 'qa' }"
                @click="chatMode !== 'qa' && switchChatMode()"
              >图纸问答</button>
            </div>
          </div>
          <el-input
            :model-value="inputText"
            type="textarea"
            :rows="3"
            :placeholder="placeholder ?? '请输入你的工程算量需求...'"
            resize="none"
            class="chat-input"
            @update:model-value="emit('update:inputText', $event)"
          />
          <el-button type="primary" class="send-btn" @click="emit('send')">
            <el-icon><Promotion /></el-icon>
            发送
          </el-button>
        </div>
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
import {
  ArrowRight,
  Back,
  CircleCheck,
  CircleClose,
  Document,
  Loading,
  Promotion,
} from '@element-plus/icons-vue'
import RiskReportModal from './RiskReportModal.vue'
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
  /** 当前对话模式：text2sql 或 qa */
  chatMode: ChatMode
  /** 正在生成工程量清单（按钮 loading 状态） */
  generatingBill: boolean
  /** 正在生成 BIM 模型（按钮 loading 状态） */
  generatingBim: boolean
  /** 当前项目的 IFC 模型地址（生成BIM后由后端返回） */
  bimUrl?: string | null
  /** 输入框 placeholder 文案 */
  placeholder?: string
  /** 当前项目 ID */
  projectId: number
}>()

const emit = defineEmits<{
  'back': []
  'send': []
  'update:inputText': [value: string]
  'ai-fix': []
  'export-bill': []
  'export-bim': []
  /** 算量主流程全部完成（所有步骤 status=completed），允许进入 text2sql 对话 */
  'task-complete': []
  /** 切换对话模式：text2sql ↔ qa */
  'update:chatMode': [mode: ChatMode]
  /** 打开 Excel 查看弹窗 */
  'open-excel': [url: string, title?: string]
  /** 打开 BIM 查看器弹窗 */
  'open-bim': [payload: { projectId: number | null; ifcUrl: string | null }]
  /** 打开楼层三维查看弹窗 */
  'open-ifc-viewer': []
  /** 打开 text2sql 表格结果弹窗 */
  'open-table': [card: TableCardData]
}>()

function switchChatMode() {
  emit('update:chatMode', props.chatMode === 'text2sql' ? 'qa' : 'text2sql')
}

// ─── Fixed 5-step plan ───────────────────────────────────────────────────────

const STEP_DEFINITIONS: Omit<CalculationStep, 'percentage' | 'status' | 'startTime'>[] = [
  { id: 'drawing-pre',              name: '预处理',         timeWindow: 0, estimatedDuration: 20  },
  { id: 'drawing-split',            name: '图纸划分',       timeWindow: 0, estimatedDuration: 120 },
  { id: 'circuit_detection_node', name: '构件识别',       timeWindow: 0, estimatedDuration: 60  },
  { id: 'inference-property',       name: '属性规格推理',   timeWindow: 0, estimatedDuration: 120 },
  { id: 'other-component-complete', name: '其他构件生成',   timeWindow: 0, estimatedDuration: 120 },
]

// ─── Running 步骤进度动画 ────────────────────────────────────────────────────

/** 每个 running 步骤的模拟进度：0 → 90%，在 estimatedDuration 内完成 */
const ANIM_TARGET = 90
let _rafId: number | null = null

/** 内部状态：记录每个步骤的模拟进度（仅对 running 步骤有效） */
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
    // 触发 Vue 响应式更新（通过 reactive 对象修改）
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
    // running 步骤：从 startTime 开始模拟进度 0 → 90%，完成后才变为 100
    if (base.status === 'running') {
      return {
        ...base,
        percentage: Math.round(_simProgress[def.id] ?? 0),
      }
    }
    return base
  }),
)

const activeStepIndex = computed(() =>
  resolvedRows.value.findIndex((s) => s.status === 'running'),
)

/** 所有步骤都已完成 */
const allStepsCompleted = computed(() =>
  resolvedRows.value.every((s) => s.status === 'completed'),
)

/**
 * 当 allStepsCompleted 首次由 false 变为 true 时（即算量主流程完成），
 * 通知父组件允许进入 text2sql 对话流程。
 * 仅触发一次，避免重复 emit。
 */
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

/** 初始化日志：level=0 且无 stepId */
const initLogs = computed(() => props.logs.filter((l) => l.level === 0 && !l.stepId))

/**
 * 按 stepId 标签匹配：每个步骤显示自己 stepId 对应的日志（最多 1 条）。
 * 即使同一步骤被轮询多次推入了多条日志，也只取最新 1 条。
 */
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

/**
 * 展开状态记录：Set 中存储的是已展开的步骤索引。
 * 用 reactive Set 而非普通 Set，确保 Vue 能追踪变化。
 */
const expandedSteps = reactive(new Set<number>())

/** 切换指定步骤的展开状态 */
function toggleStep(index: number) {
  if (expandedSteps.has(index)) {
    expandedSteps.delete(index)
  }
  else {
    expandedSteps.add(index)
  }
}

/** 监听 steps 变化，自动展开/收起步骤面板 */
watch(
  () => props.steps.map((s) => s.status),
  (newStatuses, oldStatuses) => {
    if (!newStatuses) return
    newStatuses.forEach((status, idx) => {
      if (status === 'running') {
        // 进行中 → 自动展开
        expandedSteps.add(idx)
        // 同时收起已完成的上一步，避免列表过密
        if (idx > 0 && oldStatuses?.[idx - 1] === 'completed') {
          expandedSteps.delete(idx - 1)
        }
      }
      else if (status === 'completed') {
        // 完成 → 保持展开以显示最终日志，稍后可手动收起
        expandedSteps.add(idx)
      }
      else if (status === 'failed') {
        // 失败 → 自动展开以显示错误信息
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

/** 风险报告弹窗显示状态 */
const riskModalVisible = ref(false)

/** 消息列表容器 ref，用于自动滚动 */
const messagesContainerRef = ref<HTMLElement | null>(null)

/**
 * 监听 messages 变化，自动滚动到底部。
 * 使用 nextTick 确保 DOM 已更新后再执行滚动。
 * 只有当用户未主动滚动（滚动距离 < 50px）时才自动滚动，
 * 否则用户可能正在查看历史消息，不应打断。
 */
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

/** 监听 logs 变化，自动滚动到底部（同上，尊重用户主动滚动） */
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

/** 点击 BIM 卡片触发 BIM 查看器弹窗 */
const handleOpenBim = () => {
  emit('open-bim', { projectId: null, ifcUrl: props.bimUrl ?? null })
}

/** 打开风险报告弹窗 */
function openRiskReport() {
  riskModalVisible.value = true
}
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

/* 拖拽期间临时禁用 transition，避免卡顿 */
.chat-sidebar--dragging {
  transition: width 0s !important;
}

/* 透明遮罩层：覆盖全局，保证拖拽事件不被 canvas 等吞噬 */
.resize-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  cursor: ew-resize;
  background: transparent;
  user-select: none;
}

/* 拖拽手柄 */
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

/* ── 消息气泡 ────────────────────────────────────────────────────────────── */
.message-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.message-item--user { align-items: flex-end; }
.message-item--ai  { align-items: flex-start; }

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
.file-tag .el-icon { font-size: 14px; }

.message-bubble {
  max-width: 85%;
  padding: 12px 16px;
  border-radius: 12px;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}
.user-bubble {
  background-color: #3761ff;
  color: #ffffff;
  border-radius: 12px 12px 4px 12px;
}
.ai-bubble {
  background-color: #f0f0f0;
  color: #1a1a1a;
  border-radius: 12px 12px 12px 4px;
}
.message-item--ai .message-bubble.ai-bubble {
  font-size: 13px;
  color: #666;
  background-color: transparent;
  padding: 0 0 8px;
}

/* ── 常驻总览表 ──────────────────────────────────────────────────────────── */
.progress-overview {
  width: 100%;
  border: 1px solid #e8e8e8;
  border-radius: 10px;
  overflow: hidden;
  margin-top: 4px;
}
.overview-header {
  display: grid;
  grid-template-columns: 95px 115px 1fr;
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
  grid-template-columns: 95px 115px 1fr;
  gap: 4px;
  align-items: center;
  padding: 6px 8px;
  border-bottom: 1px solid #f0f0f0;
  transition: background 0.2s;
  overflow: hidden;
}
.overview-row:last-of-type { border-bottom: none; }
.overview-row--active { background: #f0f5ff; }
.overview-row--done .cell-name { color: #52c41a; }

.overview-cell {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #333;
}
.overview-cell--name { gap: 6px; font-weight: 500; }

.cell-check .el-icon { color: #52c41a; font-size: 16px; }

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
.overview-cell--progress { gap: 8px; }
.row-progress { flex: 1; }
.row-pct {
  font-size: 11px;
  font-weight: 600;
  color: #3761ff;
  width: 32px;
  text-align: right;
  flex-shrink: 0;
}
.overview-row--done .row-pct { color: #52c41a; }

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
.footer-progress { flex: 1; }
.footer-pct {
  font-size: 13px;
  font-weight: 700;
  color: #3761ff;
  width: 40px;
  text-align: right;
  flex-shrink: 0;
}

/* ── 实时日志流（可折叠层级列表） ──────────────────────────────────────── */
.log-stream {
  width: 100%;
  margin-top: 4px;
}

/* 初始化日志行 */
.log-init-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 0;
  font-size: 13px;
}
.log-init-text {
  color: #666;
  font-size: 13px;
}

/* 步骤分组容器 */
.log-step-group {
  padding: 4px 0;
}

/* 步骤头部（可点击） */
.log-step-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 0;
  cursor: pointer;
  transition: opacity 0.15s;
  user-select: none;
}
.log-step-header:hover { opacity: 0.75; }

/* 步骤状态图标 */
.step-icon {
  font-size: 15px;
  flex-shrink: 0;
}
.step-icon--success { color: #52c41a; }
.step-icon--running { color: #3761ff; }
.step-icon--pending {
  display: inline-block;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #d0d0d0;
  flex-shrink: 0;
}
.step-icon--failed { color: #ff4d4f; }

.step-name {
  flex: 1;
  font-size: 13px;
  color: #666;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.log-step-header--failed .step-name { color: #ff4d4f; }

/* 折叠箭头 */
.step-arrow {
  font-size: 12px;
  color: #bbb;
  transition: transform 0.2s ease;
  flex-shrink: 0;
}
.step-arrow--open {
  transform: rotate(90deg);
  color: #888;
}

/* 步骤详情（可折叠内容） */
.log-step-body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.25s ease;
  overflow: hidden;
}
.log-step-body--visible {
  grid-template-rows: 1fr;
}
.log-step-body > div {
  overflow: hidden;
}

.log-detail-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 3px 0 3px 24px;
}

/* 共享图标样式 */
.log-icon {
  font-size: 14px;
  flex-shrink: 0;
  margin-top: 1px;
}
.log-icon--success { color: #52c41a; }
.log-icon--error   { color: #ff4d4f; }

.log-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #d9d9d9;
  flex-shrink: 0;
  margin-top: 5px;
}

.log-detail-text {
  flex: 1;
  font-size: 12px;
  color: #666;
  line-height: 1.6;
  word-break: break-word;
}

.log-detail-text--loading::after {
  content: '';
  display: inline-block;
  animation: ellipsis-bounce 1.4s infinite steps(4, end);
}

@keyframes ellipsis-bounce {
  0%   { content: ''; }
  25%  { content: '.'; }
  50%  { content: '..'; }
  75%  { content: '...'; }
  100% { content: ''; }
}

/* 动态日志流滚动条美化 */
.chat-messages::-webkit-scrollbar,
.log-init-row::-webkit-scrollbar { display: none; }

/* ── 底部输入框 ──────────────────────────────────────────────────────────── */
.input-section {
  width: 100%;
  padding: 12px 16px 16px;
  flex-shrink: 0;
  box-sizing: border-box;
}
.chat-input-wrapper {
  background-color: #ffffff;
  border-radius: 12px;
  padding: 16px;
  border: 1px solid #e8e8e8;
  position: relative;
}
.chat-input :deep(.el-textarea) { border: none; }
.chat-input :deep(.el-textarea__inner) {
  border: none !important;
  padding: 8px 12px 32px;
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
.send-btn {
  position: absolute;
  right: 16px;
  bottom: 16px;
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
.send-btn .el-icon { margin-right: 6px; }

/* ── 底部快捷操作胶囊按钮 ─────────────────────────────────────────────────── */
.quick-actions-capsules {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.capsule-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 14px;
  background: #ffffff;
  border: 1px solid #d9e4ff;
  border-radius: 100px;
  font-size: 13px;
  color: #333;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s, color 0.2s, box-shadow 0.2s;
  flex-shrink: 0;
}

.capsule-btn:hover:not(:disabled) {
  background: #3761ff;
  border-color: #3761ff;
  color: #ffffff;
  box-shadow: 0 2px 8px rgba(55, 97, 255, 0.25);
}

.capsule-btn:hover:not(:disabled) .el-icon {
  transform: translateX(2px);
}

.capsule-btn .el-icon {
  font-size: 13px;
  transition: transform 0.2s;
  flex-shrink: 0;
}

.capsule-btn:disabled {
  background: #f5f5f5;
  border-color: #e0e0e0;
  color: #aaa;
  cursor: not-allowed;
  box-shadow: none;
}

.capsule-btn:disabled:hover {
  background: #f5f5f5;
  border-color: #e0e0e0;
  color: #aaa;
}

/* ── IFC 三维查看胶囊 ─────────────────────────────────────────────────── */
.capsule-btn--ifc {
  border-color: #d9f7bf;
}

.capsule-btn--ifc:hover:not(:disabled) {
  background: #52c41a;
  border-color: #52c41a;
  box-shadow: 0 2px 8px rgba(82, 196, 26, 0.3);
}

/* ── 工程量清单卡片 ─────────────────────────────────────────────────────── */
.qto-card {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  max-width: 320px;
  padding: 14px 16px;
  background-color: #f0f5ff;
  border: 1.5px solid #3761ff;
  border-radius: 10px;
  margin-top: 4px;
}

.qto-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background-color: #e8eeff;
  border-radius: 8px;
  color: #3761ff;
  flex-shrink: 0;
}

.qto-card__body {
  flex: 1;
  min-width: 0;
}

.qto-card__title {
  font-size: 13px;
  font-weight: 600;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.qto-card__subtitle {
  font-size: 12px;
  color: #666;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.qto-card__arrow {
  display: flex;
  align-items: center;
  color: #999;
  flex-shrink: 0;
  transition: color 0.2s, transform 0.2s;
}

.qto-card:hover .qto-card__arrow {
  color: #3761ff;
  transform: translateX(3px);
}

/* ── BIM 模型卡片 ─────────────────────────────────────────────────────────── */
.bim-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  margin-top: 12px;
  background: #fff8f0;
  border: 1px solid #ffe0b2;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s;
}

.bim-card:hover {
  border-color: #ff7c00;
  background: #fff3e0;
}

.bim-card__icon {
  color: #ff7c00;
  flex-shrink: 0;
  display: flex;
}

.bim-card__body {
  flex: 1;
  min-width: 0;
}

.bim-card__title {
  font-size: 13px;
  font-weight: 600;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bim-card__subtitle {
  font-size: 12px;
  color: #666;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bim-card__arrow {
  display: flex;
  align-items: center;
  color: #999;
  flex-shrink: 0;
  transition: color 0.2s, transform 0.2s;
}

.bim-card:hover .bim-card__arrow {
  color: #ff7c00;
  transform: translateX(3px);
}

/* ── BIM 生成按钮 ─────────────────────────────────────────────────────────── */
.action-btn--bim {
  border-color: #ffe0b2;
}

.action-btn--bim:hover {
  background: #ff7c00;
  border-color: #ff7c00;
}

.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.action-btn:disabled:hover {
  background: #ffffff;
  border-color: #d9e4ff;
  color: #333;
}

/* ── text2sql 表格卡片 ─────────────────────────────────────────────────── */
.table-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid #e8e8e8;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s;
}

.table-card:hover {
  border-color: #52c41a;
  background: #f6ffed;
}

.table-card__icon {
  color: #52c41a;
  flex-shrink: 0;
  display: flex;
}

.table-card__body {
  flex: 1;
  min-width: 0;
}

.table-card__title {
  font-size: 13px;
  font-weight: 600;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.table-card__subtitle {
  font-size: 12px;
  color: #666;
  margin-top: 2px;
}

.table-card__arrow {
  display: flex;
  align-items: center;
  color: #999;
  flex-shrink: 0;
  transition: color 0.2s, transform 0.2s;
}

.table-card:hover .table-card__arrow {
  color: #52c41a;
  transform: translateX(3px);
}

/* ── 模式切换栏 ─────────────────────────────────────────────────────────── */
.mode-toggle-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.mode-toggle-label {
  font-size: 12px;
  color: #999;
  flex-shrink: 0;
}

.mode-toggle-group {
  display: flex;
  background: #f0f0f0;
  border-radius: 8px;
  padding: 2px;
  gap: 2px;
}

.mode-toggle-btn {
  padding: 4px 12px;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  background: transparent;
  color: #666;
  transition: background 0.2s, color 0.2s;
}

.mode-toggle-btn--active {
  background: #ffffff;
  color: #3761ff;
  font-weight: 600;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
}

/* ── 图纸问答卡片 ─────────────────────────────────────────────────────────── */
.qa-answer-card {
  width: 100%;
  max-width: 340px;
  border: 1px solid #e8e8e8;
  border-radius: 10px;
  overflow: hidden;
  margin-top: 4px;
}

.qa-answer__question {
  padding: 10px 14px;
  background: #f5f5f5;
  font-size: 13px;
  color: #666;
  font-style: italic;
  border-bottom: 1px solid #e8e8e8;
}

.qa-answer__question::before {
  content: 'Q: ';
  font-weight: 600;
  color: #3761ff;
}

.qa-answer__answer {
  padding: 12px 14px;
  font-size: 13px;
  color: #1a1a1a;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}

.qa-answer__answer::before {
  content: 'A: ';
  font-weight: 600;
  color: #52c41a;
}

.qa-answer__sources {
  padding: 10px 14px;
  border-top: 1px solid #f0f0f0;
  background: #fafafa;
}

.qa-sources-title {
  font-size: 12px;
  font-weight: 600;
  color: #999;
  margin-bottom: 6px;
}

.qa-source-item {
  display: flex;
  gap: 6px;
  font-size: 12px;
  color: #666;
  line-height: 1.5;
  margin-bottom: 4px;
}

.qa-source-id {
  color: #3761ff;
  font-weight: 600;
  flex-shrink: 0;
}

.qa-source-text {
  word-break: break-word;
}
</style>
