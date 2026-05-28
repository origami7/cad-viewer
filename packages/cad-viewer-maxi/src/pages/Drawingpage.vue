<template>
  <div class="drawing-page">
    <!-- 左侧：对话与进度侧边栏 -->
    <ChatSidebar
      :messages="messages"
      :steps="steps"
      :logs="logs"
      :input-text="inputText"
      :chat-mode="chatMode"
      :generating-bill="generatingBill"
      :generating-bim="generatingBim"
      :bim-url="currentBimUrl"
      :project-id="store.projectId ?? 0"
      :placeholder="hasCompletedTask ? '输入查询内容，我会根据项目数据回答...' : '请输入你的工程算量需求...'"
      @back="handleBack"
      @send="handleSend"
      @update:input-text="inputText = $event"
      @update:chat-mode="chatMode = $event"
      @export-bill="handleExportBill"
      @export-bim="handleExportBim"
      @open-excel="openExcelViewer"
      @open-bim="handleOpenBim"
      @open-ifc-viewer="openIfcViewer"
      @open-table="openTableViewer"
      @ai-fix="openRiskReport"
      @task-complete="hasCompletedTask = true"
    />

    <!-- 中间：工程量清单侧边栏 -->
    <ChecklistSidebar
      v-model:collapsed="sidebarCollapsed"
      :project-id="store.projectId ?? 0"
      :tree-data="billTree"
      :bill-loading="billLoading"
      @node-select="handleNodeSelect"
      @detail-select="handleDetailSelect"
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
        <el-button size="small" type="warning" @click="testGetCanvas90">
          调试 getCanvas
        </el-button>
        <el-button size="small" type="info" @click="testGetComponent90">
          调试 getComponent
        </el-button>
        <el-input-number
          v-model="testId"
          :min="1"
          size="small"
          controls-position="right"
          style="width: 100px"
        />
        <el-button size="small" type="primary" @click="testGetProject">
          调试 getProject
        </el-button>
      </div>
    </div>

    <!-- Excel 查看弹窗（叠加在 CAD 上方） -->
    <ExcelViewerModal
      v-if="excelViewerVisible"
      :excel-url="excelViewerUrl"
      :title="excelViewerTitle"
      @close="closeExcelViewer"
    />

    <!-- text2sql 表格结果弹窗 -->
    <TableViewerModal
      v-if="tableViewerVisible && tableViewerData"
      :data="tableViewerData!"
      @close="closeTableViewer"
    />

    <!-- IFC 楼层选择弹窗 -->
    <IfcViewerModal
      v-if="ifcViewerVisible"
      v-model="ifcViewerVisible"
      :project-id="store.projectId ?? 0"
      @confirm="openIfcViewerWithFloor"
    />

    <!-- AI 识别修改提示 — 风险报告弹窗 -->
    <RiskReportModal
      v-if="riskModalVisible"
      :project-id="store.projectId ?? 0"
      @close="riskModalVisible = false"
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
import { onUnmounted, ref } from 'vue'
import { AcApQuitCmd } from '../commands'
import ChatSidebar from '../components/drawing-page/ChatSidebar.vue'
import ChecklistSidebar, {
  type BillNode,
} from '../components/drawing-page/ChecklistSidebar.vue'
import ExcelViewerModal from '../components/drawing-page/ExcelViewerModal.vue'
import TableViewerModal from '../components/drawing-page/TableViewerModal.vue'
import IfcViewerModal from '../components/bim-viewer/IfcViewerModal.vue'
import RiskReportModal from '../components/drawing-page/RiskReportModal.vue'
import type {
  CalculationStep,
  ChatMessage,
  StepStatus,
  SubTaskLog,
  TableCardData,
  ChatMode,
} from '@/types/chat-sidebar'
import type { CanvasDto, ProjectCanvasResponse, ComponentDetailDto } from '../api/project'
import {
  createBBox,
  clearAllBBoxes,
  createLine,
  clearAllLines,
  createLocationMarker,
  clearAllLocationMarkers,
} from '../composables/drawing-page'
import {
  getCanvas,
  getComponent,
  getProjectDetails,
  qtoCreate,
  qtoQuery,
  getResultApi,
  canvasAskApi,
  addDrawingProjectMessageApi,
} from '../api/project'
import { initializeLocale } from '../locale'
import { store, user } from '../store'

// Props & Emits
const emit = defineEmits<{
  (e: 'back'): void
  (e: 'update:inputText', value: string): void
  (e: 'open-bim', payload: { projectId: number | null; ifcUrl: string | null }): void
}>()

// State
const selectedMode = ref<AcEdOpenMode>(AcEdOpenMode.Write)
const sidebarCollapsed = ref(false)

const inputText = ref('')

/** 调试用：手动输入的测试 ID */
const testId = ref(90)

// ─── 工程量清单生成状态 ─────────────────────────────────────────────────
/** 正在生成工程量清单（按钮 loading + 轮询中） */
const generatingBill = ref(false)
let qtoPollTimer: ReturnType<typeof setTimeout> | null = null

// ─── BIM 模型生成状态 ─────────────────────────────────────────────────
/** 正在生成 BIM 模型（按钮 loading + 轮询中） */
const generatingBim = ref(false)
let bimPollTimer: ReturnType<typeof setTimeout> | null = null
/** 当前 BIM 模型的 URL（由 pollBimUntilDone 填充） */
const currentBimUrl = ref<string | null>(null)

// ─── Excel 查看弹窗状态 ─────────────────────────────────────────────────
const excelViewerVisible = ref(false)
const excelViewerUrl = ref('')
const excelViewerTitle = ref('')

// ─── 表格查看弹窗状态 ─────────────────────────────────────────────────
const tableViewerVisible = ref(false)
const tableViewerData = ref<{
  reportName: string
  columns: string[]
  rows: Record<string, unknown>[]
  total: number
  type: 1 | 2
} | null>(null)
const riskModalVisible = ref(false)

// ─── 计量任务完成标志 ─────────────────────────────────────────────────
/** 首次计量任务是否已完成，完成后后续发送走 text2sql 对话流程 */
const hasCompletedTask = ref(false)

/** 对话模式：text2sql 查询数据报表，或 qa 图纸问答检索知识库 */
const chatMode = ref<ChatMode>('qa')

/** 图纸问答多轮会话 ID（buzTaskId），由后端自动生成时返回 */
const buzTaskId = ref<string | null>(null)

function openExcelViewer(url: string, title?: string) {
  excelViewerUrl.value = url
  excelViewerTitle.value = title ?? '工程量清单'
  excelViewerVisible.value = true
}

function closeExcelViewer() {
  excelViewerVisible.value = false
  excelViewerUrl.value = ''
  excelViewerTitle.value = ''
}

function openTableViewer(card: TableCardData) {
  tableViewerData.value = {
    reportName: card.reportName,
    columns: card.columns,
    total: card.total,
    rows: card.rows,
    type: card.type,
  }
  tableViewerVisible.value = true
}

function closeTableViewer() {
  tableViewerVisible.value = false
  tableViewerData.value = null
}

function openRiskReport() {
  riskModalVisible.value = true
}

// ─── IFC 楼层选择 & BIM 三维查看弹窗状态 ───────────────────────────────────
const ifcViewerVisible = ref(false)

function openIfcViewer() {
  ifcViewerVisible.value = true
}

function openIfcViewerWithFloor(floorRecord: import('../api/floor').FloorRecord) {
  ifcViewerVisible.value = false
  const url = `http://192.168.31.203:5714/?projectId=${store.projectId}&floorId=${floorRecord.id}`
  window.open(url, '_blank')
}

// ─── 工程量清单树（由算量流程完成后填充） ──────────────────────────────────
const billTree = ref<BillNode[]>([])
const componentData = ref<import('../api/project').ProjectComponentResponse | null>(null)

/** 根据 ProjectDetail.mainBill / ProjectRecord.otherBill JSON 构造树 */
function buildBillTree(billJson: string): BillNode[] {
  const raw = JSON.parse(billJson)
  return parseBillArray(raw)
}

/** 将 getComponent 接口返回的构件清单转换为 BillNode 树 */
function buildBillTreeFromComponent(data: import('../api/project').ProjectComponentResponse): BillNode[] {
  if (!data.buildings || data.buildings.length === 0) return []

  const roots: BillNode[] = []

  for (const building of data.buildings) {
    const buildingNode: BillNode = {
      id: `bld_${building.buildName}`,
      name: building.buildName,
      level: 0,
      isLeaf: false,
      children: [],
    }

    // ─── 同楼层名可能重复出现，按 name 合并去重，保留有数据的那个 ──
    const floorMap = new Map<string, import('../api/project').FloorSystemDto>()
    for (const floor of building.floorDtos ?? []) {
      const existing = floorMap.get(floor.floorName)
      const existingHasData = existing?.summaryList && Object.keys(existing.summaryList).length > 0
      const currentHasData = floor.summaryList && Object.keys(floor.summaryList).length > 0
      if (!existing || (!existingHasData && currentHasData)) {
        floorMap.set(floor.floorName, floor)
      }
    }

    for (const [floorName, floor] of floorMap) {
      if (!floor.summaryList || Object.keys(floor.summaryList).length === 0) continue

      const floorNode: BillNode = {
        id: `floor_${building.buildName}_${floorName}`,
        name: floorName,
        level: 1,
        isLeaf: false,
        children: [],
      }

      for (const [componentType, items] of Object.entries(floor.summaryList)) {
        const typeNode: BillNode = {
          id: `type_${building.buildName}_${floorName}_${componentType}`,
          name: componentType,
          level: 2,
          isLeaf: false,
          children: [],
        }

        for (const item of items ?? []) {
          // componentName 为空时，用 specification + componentType 兜底
          const displayName = item.componentName
            ? item.componentName.replace(/^VALUE_/, '')
            : (item.specification ? `${item.specification} ${item.componentType}` : item.componentType)

          const leafNode: BillNode = {
            id: `comp_${item.componentName}_${item.componentType}_${Math.random().toString(36).slice(2, 8)}`,
            name: displayName,
            quantity: item.totalAmount || undefined,
            unit: item.unit ?? undefined,
            level: 3,
            isLeaf: true,
            count: item.count,
            properties: {
              componentName: item.componentName,
              componentType: item.componentType,
              specification: item.specification ?? '',
              material: item.material ?? '',
              unit: item.unit ?? '',
              floorName: floorName,
              count: item.count,
            },
          }
          typeNode.children!.push(leafNode)
        }

        if (typeNode.children!.length > 0) {
          floorNode.children!.push(typeNode)
        }
      }

      if (floorNode.children!.length > 0) {
        buildingNode.children!.push(floorNode)
      }
    }

    if (buildingNode.children!.length > 0) {
      roots.push(buildingNode)
    }
  }

  return roots
}

/** 将后端返回的扁平数组转换为 BillNode 树 */
function parseBillArray(arr: Record<string, unknown>[]): BillNode[] {
  if (!Array.isArray(arr) || arr.length === 0) return []

  const nodeMap = new Map<string, BillNode>()
  const roots: BillNode[] = []

  for (const item of arr) {
    const id = String(item.id ?? item.code ?? '')
    const children = item.children as unknown[]
    const node: BillNode = {
      id,
      name: String(item.name ?? item.componentName ?? item.title ?? ''),
      quantity: typeof item.quantity === 'number' ? item.quantity
        : typeof item.qty === 'number' ? item.qty : undefined,
      unit: String(item.unit ?? item.unitName ?? ''),
      level: 0,
      isLeaf: !children || children.length === 0,
      elementId: String(item.elementId ?? item.componentId ?? ''),
      coordinates: item.x != null && item.y != null
        ? { x: Number(item.x), y: Number(item.y) }
        : undefined,
      properties: {
        spec:      String(item.spec ?? item.specification ?? ''),
        formula:   String(item.formula ?? item.calculation ?? ''),
        system:    String(item.system ?? item.subProjectName ?? ''),
        material:  String(item.material ?? ''),
        layer:     String(item.layer ?? ''),
      } as Record<string, string | number | boolean>,
      children: [],
    }
    nodeMap.set(id, node)
  }

  for (const item of arr) {
    const id = String(item.id ?? item.code ?? '')
    const parentId = String(item.parentId ?? item.parentCode ?? '')
    const node = nodeMap.get(id)
    if (!node) continue
    if (parentId && nodeMap.has(parentId)) {
      nodeMap.get(parentId)!.children!.push(node)
      node.level = (nodeMap.get(parentId)!.level ?? 0) + 1
    }
    else {
      roots.push(node)
    }
  }

  return roots
}

// ─── 统一消息列表（role 区分 user / ai，isProgress 标记算量消息） ───────────
const messages = ref<ChatMessage[]>([])

// ─── 算量进度状态（由父组件直接驱动，ChatSidebar 纯展示） ───────────────────
const steps = ref<CalculationStep[]>([])
const logs = ref<SubTaskLog[]>([])

// Canvas list (populated after drawing-split completes)
const canvasList = ref<CanvasDto[]>([])

// DWG → DXF 转换后的文件 URL（由 getCanvas 接口返回）
const dwg2dxfUrl = ref<string>('')

// ─── 轮询状态 ─────────────────────────────────────────────────────────────

const POLL_INTERVAL = 15000
const MAX_RETRIES = 3

let pollTimer: ReturnType<typeof setTimeout> | null = null
let retryCount = 0
let aborted = false
let initLogTimer: ReturnType<typeof setTimeout> | null = null
let canvasReadyCalled = false

// ─── 独立 getComponent 轮询状态 ─────────────────────────────────────────────────
/** getComponent 轮询定时器 */
let componentPollTimer: ReturnType<typeof setTimeout> | null = null
/** getComponent 轮询是否已启动（circuit_detection_node 进入 running 后设为 true） */
let componentPollStarted = false
/** getComponent 轮询是否已完成（返回 status=1 或全部流程结束） */
let componentPollDone = false

/** 工程量清单加载中（getComponent 轮询进行中） */
const billLoading = ref(false)

/** Fixed 5-step plan; rows appear even when not yet started */
const STEP_DEFINITIONS: Omit<CalculationStep, 'percentage' | 'status'>[] = [
  { id: 'drawing-pre',             name: '预处理',        timeWindow: 0, estimatedDuration: 20  },
  { id: 'drawing-split',           name: '图纸划分',      timeWindow: 0, estimatedDuration: 120 },
  { id: 'circuit_detection_node', name: '构件识别',      timeWindow: 0, estimatedDuration: 60  },
  { id: 'inference-property',      name: '属性规格推理',  timeWindow: 0, estimatedDuration: 120 },
  { id: 'other-component-complete',name: '其他构件生成',  timeWindow: 0, estimatedDuration: 120 },
]

/** 后端 node 值直接映射为前端 step id（一一对应） */
const backendNodeToStepId: Record<string, string> = {
  'drawing-pre':            'drawing-pre',
  'drawing-split':         'drawing-split',
  'circuit_detection_node':     'circuit_detection_node',
  'inference-property':    'inference-property',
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
  componentPollStarted = false
  componentPollDone = false
  canvasReadyCalled = false
  _poll(projectId)
}

function abortPolling() {
  aborted = true
  if (pollTimer !== null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
  abortComponentPoll()
  componentPollDone = true
}

/**
 * 直接更新 steps / logs 状态（替代旧的 updateProgress 模式），
 * 由父组件驱动，ChatSidebar 纯响应式展示。
 */
/** 各步骤进行中的文案 */
const STEP_LOG_MESSAGES: Record<string, string> = {
  'drawing-pre':             '图纸预处理：正在进行图纸清洗、渲染、格式转化，请稍后',
  'drawing-split':           '图纸划分：正在进行楼层信息读取、图纸分割、自动定位，请稍后',
  'circuit_detection_node':     '构件识别：正在进行设备、管道、立管识别，请稍后',
  'inference-property':     '属性规格推理：正在进行设备、管道的属性规格推理，请稍后',
  'other-component-complete': '其他构件生成：正在进行支架、套管等零星构件的推理，请稍后',
}

/** 各步骤完成时的成功文案 */
const STEP_SUCCESS_MESSAGES: Record<string, string> = {
  'drawing-pre':             '图纸预处理：图纸清洗、渲染、格式转换成功，下一步进行图纸划分。',
  'drawing-split':           '图纸划分：楼层信息读取成功，图纸分割和自动定位成功，下一步进行构件识别。',
  'circuit_detection_node':     '构件识别：设备识别成功，管道识别成功，立管识别成功，下一步进行属性规格的推理。',
  'inference-property':     '属性规格推理：设备规格推理成功，管道属性推理成功，立管构建成功，下一步进行其他构件生成。',
  'other-component-complete': '其他构件生成：管件、支架、套管等推理成功。',
}

function applyStepUpdate(
  stepId: string,
  percentage: number,
  _info: string | undefined,
  status: StepStatus,
) {
  const arr = [...steps.value]
  const idx = arr.findIndex((s) => s.id === stepId)

  const stepDef = STEP_DEFINITIONS.find((d) => d.id === stepId)
  const existing = idx >= 0 ? arr[idx] : null
  const entry: CalculationStep = {
    id: stepId,
    name: stepDef?.name ?? stepId,
    timeWindow: stepDef?.timeWindow ?? 0,
    estimatedDuration: stepDef?.estimatedDuration ?? 20,
    percentage,
    status,
    // 只在步骤首次进入 running 时设置 startTime，后续轮询不覆盖
    startTime:
      status === 'running' && existing?.status !== 'running'
        ? Date.now()
        : existing?.startTime,
  }

  if (idx >= 0) {
    arr[idx] = entry
  }
  else {
    arr.push(entry)
  }

  steps.value = arr

  // ── 日志管理 ──────────────────────────────────────────────────────────────
  const logTitle = _info ?? STEP_LOG_MESSAGES[stepId] ?? ''
  // 查找该 stepId 在 level=2 的已有日志
  const existingIdx = logs.value.findIndex((l) => l.stepId === stepId && l.level === 2)

  if (status === 'running') {
    if (existingIdx === -1) {
      // 不存在 → 新建 loading 日志
      logs.value = [
        ...logs.value,
        {
          title: logTitle,
          type: 'loading',
          level: 2,
          timestamp: new Date().toISOString(),
          stepId,
        },
      ]
    }
    else {
      // 已存在 → 有实时文案则更新 title
      if (_info) {
        const arr = [...logs.value]
        arr[existingIdx] = { ...arr[existingIdx], title: _info }
        logs.value = arr
      }
    }
  }
  else if (status === 'completed') {
    const successMsg = STEP_SUCCESS_MESSAGES[stepId] ?? _info ?? logTitle
    if (existingIdx === -1) {
      // 状态跳跃（无 loading 阶段）→ 直接新建 success 日志
      logs.value = [
        ...logs.value,
        {
          title: successMsg,
          type: 'success',
          level: 2,
          timestamp: new Date().toISOString(),
          stepId,
        },
      ]
    }
    else {
      // 已有 loading → 改为 success 并更新为最终成功文案
      const arr = [...logs.value]
      arr[existingIdx] = { ...arr[existingIdx], type: 'success', title: successMsg }
      logs.value = arr
    }
  }

  else if (status === 'failed') {
    const errorMsg = _info ?? '该步骤执行失败'
    if (existingIdx === -1) {
      logs.value = [
        ...logs.value,
        {
          title: errorMsg,
          type: 'error',
          level: 2,
          timestamp: new Date().toISOString(),
          stepId,
        },
      ]
    }
    else {
      const arr = [...logs.value]
      arr[existingIdx] = { ...arr[existingIdx], type: 'error', title: errorMsg }
      logs.value = arr
    }
  }

  // drawing-split 完成时触发 getCanvas（仅执行一次）
  if (stepId === 'drawing-split' && status === 'completed' && !canvasReadyCalled) {
    canvasReadyCalled = true
    handleCanvasReady()
  }
}

async function _poll(projectId: number) {
  if (aborted) return

  try {
    const detail = await getProjectDetails(projectId)
    retryCount = 0

    // 将 detail.details 映射为 steps / logs 更新
    detail.details.forEach((d) => {
      const stepId = backendNodeToStepId[d.node] ?? d.node
      if (stepId) {
        applyStepUpdate(
          stepId,
          backendStatusToPercentage(d.status),
          d.info ?? undefined,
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

    // ─── 独立 getComponent 轮询 ──────────────────────────────────────────────
    const componentStep = detail.details.find((d) => d.node === 'circuit_detection_node')
    const componentCompleted = componentStep?.status === '1'

    // circuit_detection_node 变为 completed → 启动独立轮询，每 10s 调用一次 getComponent，直到返回 status=1
    if (componentCompleted && !componentPollStarted && !componentPollDone) {
      componentPollStarted = true
      billLoading.value = true
      pollComponentUntilDone(projectId)
    }

    // 全部流程结束 → 强制停止 getComponent 轮询
    if (allMainDone && !componentPollDone) {
      componentPollDone = true
      abortComponentPoll()
    }
    // ─── 独立 getComponent 轮询结束 ─────────────────────────────────────────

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

// ─── 独立 getComponent 轮询 ──────────────────────────────────────────────────────

/** 停止 getComponent 轮询 */
function abortComponentPoll() {
  if (componentPollTimer !== null) {
    clearTimeout(componentPollTimer)
    componentPollTimer = null
  }
  billLoading.value = false
}

/**
 * 独立轮询 getComponent 接口：
 * - circuit_detection_node 进入 running 后由 _poll 触发
 * - 每 10s 调用一次 getComponent，实时更新清单树
 * - getComponent.status === 1 或全局流程结束（allMainDone）时停止
 */
async function pollComponentUntilDone(projectId: number) {
  if (componentPollDone || aborted) return

  try {
    const raw = await getComponent(projectId)
    componentData.value = raw
    billTree.value = buildBillTreeFromComponent(raw)

    // getComponent.status === 1（执行完成）或全局流程已全部结束 → 停止轮询
    if (raw.status === 1) {
      componentPollDone = true
      billLoading.value = false
      abortComponentPoll()
      console.log('[DEBUG] getComponent 完成（status=1），停止轮询:', componentData.value)
      return
    }

    // 仍在进行中（status === 0），继续轮询
    if (!aborted) {
      componentPollTimer = setTimeout(() => pollComponentUntilDone(projectId), 10000)
    }
  }
  catch (err) {
    console.warn('[DEBUG] getComponent 轮询失败:', err)
    // 网络异常也继续轮询，不中断
    if (!aborted) {
      componentPollTimer = setTimeout(() => pollComponentUntilDone(projectId), 10000)
    }
  }
}

/** 初始化 / 重置 steps & logs */
function seedProgress() {
  steps.value = STEP_DEFINITIONS.map((def) => ({
    ...def,
    percentage: 0,
    status: 'pending' as StepStatus,
  }))
  logs.value = [
    { title: `图纸读取成功，下一步开始进行${store.projectName || '本项目'}的计量。`, type: 'loading', level: 0, timestamp: new Date().toISOString() },
  ]
  // 1s 后自动将 init log 改为 success（不覆盖后续追加的步骤日志）
  if (initLogTimer !== null) clearTimeout(initLogTimer)
  initLogTimer = setTimeout(() => {
    if (logs.value.length > 0) {
      logs.value = [
        { ...logs.value[0], type: 'success' as const },
        ...logs.value.slice(1),
      ]
    }
  }, 1000)
}

// 进入页面时从 store 同步状态：新建流程推送消息，历史记录直接轮询
const initializeFromStore = () => {
  if (store.projectId === null) return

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

const testGetCanvas90 = async () => {
  try {
    ElMessage.info(`正在请求 getCanvas(${testId.value})...`)
    const result = await getCanvas(testId.value)
    canvasList.value = result.list
    dwg2dxfUrl.value = result.dwg2dxfUrl ?? ''
    renderPicFrameBBoxes(result.list)
    ElMessage.success(`getCanvas(${testId.value}) 返回 ${result.list.length} 张图纸`)
  }
  catch (err) {
    ElMessage.error((err as Error).message || `getCanvas(${testId.value}) 请求失败`)
    console.error(`[DEBUG] getCanvas(${testId.value}) error:`, err)
  }
}

const testGetComponent90 = async () => {
  try {
    ElMessage.info(`正在请求 getComponent(${testId.value})...`)
    const result = await getComponent(testId.value)
    store.projectId = testId.value
    console.log(`[DEBUG] getComponent(${testId.value}) result:`, JSON.stringify(result, null, 2))
    componentData.value = result
    billTree.value = buildBillTreeFromComponent(result)
    ElMessage.success(
      result.status === 1
        ? `构件清单已生成，共 ${result.buildings.length} 个楼栋`
        : '构件清单生成中，暂无数据',
    )
  }
  catch (err) {
    ElMessage.error((err as Error).message || `getComponent(${testId.value}) 请求失败`)
    console.error(`[DEBUG] getComponent(${testId.value}) error:`, err)
  }
}

const testGetProject = async () => {
  try {
    ElMessage.info(`正在请求 getProject(${testId.value})...`)
    const result = await getProjectDetails(testId.value)
    console.log(`[DEBUG] getProject(${testId.value}) result:`, JSON.stringify(result, null, 2))
    ElMessage.success(`getProject(${testId.value}) 请求成功`)
  }
  catch (err) {
    ElMessage.error((err as Error).message || `getProject(${testId.value}) 请求失败`)
    console.error(`[DEBUG] getProject(${testId.value}) error:`, err)
  }
}

/** 将 getCanvas 返回的图纸列表中的 picFrame 渲染为 BBox 边界框 */
function renderPicFrameBBoxes(canvasList_: import('../api/project').CanvasDto[]) {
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
 * text2sql 对话发送流程：调用 getResultApi，追加 tableCard 消息。
 */
async function handleChatSend(query: string) {
  if (store.projectId === null) {
    ElMessage.error('项目 ID 不存在，无法发起查询')
    return
  }

  try {
    const result = await getResultApi({ projectId: store.projectId, query })
    const record = result.data?.records?.[0]
    const tableType = result.data?.type

    if (!record) {
      messages.value.push({ role: 'ai', text: '未查询到相关数据，请尝试其他表述。' })
      return
    }

    messages.value.push({
      role: 'ai',
      text: '',
      tableCard: {
        reportName: record.reportName,
        columns: record.columns,
        total: record.total,
        rows: record.rows,
        type: tableType === 1 || tableType === 2 ? tableType : 1,
      },
    })
  }
  catch (err) {
    messages.value.push({
      role: 'ai',
      text: `查询失败：${(err as Error).message}`,
    })
  }
}

/**
 * 图纸问答流程：调用 canvasAskApi（SSE），流式更新消息内容，
 * 完成后调用 addDrawingProjectMessageApi 入库。
 */
async function handleQaSend(question: string) {
  if (store.projectId === null) {
    ElMessage.error('项目 ID 不存在，无法发起问答')
    return
  }

  // 占位消息，流式过程中逐步更新 answer
  const placeholderIdx = messages.value.length
  messages.value.push({
    role: 'ai',
    text: '正在检索知识库并生成回答...',
    qaAnswer: {
      type: 'qa-answer',
      question,
      answer: '',
      sources: [],
    },
  })

  try {
    const userId = user.id ? user.id.toString() : 'anonymous'

    await canvasAskApi({
      user_question: question,
      project_id: store.projectId,
      user_id: userId,
      conversation_id: buzTaskId.value ?? undefined,
    }, (event) => {
      const msg = messages.value[placeholderIdx]
      if (!msg || !msg.qaAnswer) return

      switch (event.type) {
        case 'progress':
          if (event.text) msg.qaAnswer.answer += event.text
          break
        case 'answer':
          if (event.answer) msg.qaAnswer.answer += event.answer
          break
        case 'sources':
          if (event.sources) msg.qaAnswer.sources = event.sources
          break
        case 'done':
          if (event.answer) msg.qaAnswer.answer = event.answer
          if (event.sources) msg.qaAnswer.sources = event.sources
          break
        case 'error':
          msg.text = `问答出错：${event.error}`
          break
      }
    })

    // 问答结束，入库
    const finalMsg = messages.value[placeholderIdx]
    if (finalMsg?.qaAnswer) {
      await addDrawingProjectMessageApi({
        projectId: store.projectId,
        buzTaskId: buzTaskId.value ?? undefined,
        question,
        answer: finalMsg.qaAnswer.answer,
        sources: JSON.stringify(finalMsg.qaAnswer.sources),
      })
    }
  }
  catch (err) {
    messages.value[placeholderIdx] = {
      role: 'ai',
      text: `问答失败：${(err as Error).message}`,
    }
  }
}

const handleOpenBim = () => {
  emit('open-bim', { projectId: store.projectId, ifcUrl: currentBimUrl.value })
}

/** 停止 QTO 轮询 */
function abortQtoPoll() {
  if (qtoPollTimer !== null) {
    clearTimeout(qtoPollTimer)
    qtoPollTimer = null
  }
}

/**
 * 生成工程量清单完整流程：
 * 1. 调用 qtoCreate 触发后端任务
 * 2. 按钮进入 loading 状态
 * 3. 每 3 秒轮询 qtoQuery，直到 qtoStatus 变为 1（成功）或 2（失败）
 * 4. 成功后向消息列表追加蓝框 Excel 下载卡片
 */
async function handleExportBill() {
  if (generatingBill.value) return
  if (store.projectId === null) {
    ElMessage.warning('项目 ID 不存在，无法生成清单')
    return
  }

  generatingBill.value = true
  abortQtoPoll()

  try {
    // 步骤 1：触发生成任务
    await qtoCreate(store.projectId)

    // 步骤 2：轮询查询状态
    await pollQtoUntilDone(store.projectId)
  }
  catch (err) {
    ElMessage.error((err as Error).message || '生成工程量清单失败')
  }
  finally {
    generatingBill.value = false
  }
}

// ─── BIM 模型生成 ─────────────────────────────────────────────────────────
/**
 * 生成 BIM 模型流程：
 * 1. 调用 qtoCreate 触发生成任务（与工程量清单共用同一接口）
 * 2. 按钮进入 loading 状态
 * 3. 每 3 秒轮询 qtoQuery，直到 qtoStatus 变为 1（成功）或 2（失败）
 * 4. 成功后向消息列表追加 BIM 模型卡片
 */
async function handleExportBim() {
  if (generatingBim.value) return
  if (store.projectId === null) {
    ElMessage.warning('项目 ID 不存在，无法生成BIM模型')
    return
  }

  generatingBim.value = true
  abortBimPoll()

  try {
    await qtoCreate(store.projectId)
    await pollBimUntilDone(store.projectId)
  }
  catch (err) {
    ElMessage.error((err as Error).message || '生成BIM模型失败')
  }
  finally {
    generatingBim.value = false
  }
}

async function pollBimUntilDone(projectId: number) {
  const POLL_INTERVAL = 3000
  const MAX_POLL_ROUNDS = 100

  for (let round = 0; round < MAX_POLL_ROUNDS; round++) {
    await delay(POLL_INTERVAL)

    const detail = await qtoQuery(projectId)

    if (detail.qtoStatus === 1) {
      if (detail.bimUrl) {
        currentBimUrl.value = detail.bimUrl
        messages.value.push({
          role: 'ai',
          text: '',
          bimCard: {
            title: 'BIM 模型',
            bimUrl: detail.bimUrl,
            subtitle: 'BIM 模型已生成，点击查看详情',
          },
        })
        ElMessage.success('BIM 模型生成成功')
      }
      else {
        ElMessage.warning('BIM 模型已生成，但未返回链接')
      }
      return
    }

    if (detail.qtoStatus === 2) {
      ElMessage.error('BIM 模型生成失败，请稍后重试')
      return
    }
  }

  ElMessage.warning('BIM 模型生成超时，请稍后刷新重试')
}

function abortBimPoll() {
  if (bimPollTimer !== null) {
    clearTimeout(bimPollTimer)
    bimPollTimer = null
  }
}

async function pollQtoUntilDone(projectId: number) {
  const POLL_INTERVAL = 3000
  const MAX_POLL_ROUNDS = 100 // 避免无限轮询，约 5 分钟

  for (let round = 0; round < MAX_POLL_ROUNDS; round++) {
    await delay(POLL_INTERVAL)

    const detail = await qtoQuery(projectId)

    if (detail.qtoStatus === 1) {
      // 成功
      if (detail.mainBillExcelUrl) {
        messages.value.push({
          role: 'ai',
          text: '',
          qtoCard: {
            title: detail.mainBill ?? '工程量清单',
            excelUrl: detail.mainBillExcelUrl,
            subtitle: '已生成工程量清单，点击查看或下载 Excel 文件',
          },
        })
        ElMessage.success('工程量清单生成成功')
      }
      else {
        ElMessage.warning('工程量清单已生成，但未返回下载链接')
      }
      return
    }

    if (detail.qtoStatus === 2) {
      // 失败
      ElMessage.error('工程量清单生成失败，请稍后重试')
      return
    }

    // qtoStatus === 0，继续轮询
  }

  ElMessage.warning('工程量清单生成超时，请稍后刷新重试')
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

async function handleCanvasReady() {
  if (store.projectId === null) return
  try {
    const result: ProjectCanvasResponse = await getCanvas(store.projectId)
    canvasList.value = result.list
    dwg2dxfUrl.value = result.dwg2dxfUrl ?? ''
    renderPicFrameBBoxes(result.list)
    ElMessage.success(`已加载 ${result.list.length} 张图纸`)

    // 算量流程完成后尝试加载工程量清单
    await loadBillTree()
  }
  catch (err) {
    ElMessage.error((err as Error).message || '获取图纸列表失败')
  }
}

/** 从后端获取工程量清单并构建树 */
async function loadBillTree() {
  if (store.projectId === null) return
  try {
    const detail = await getProjectDetails(store.projectId)
    // mainBill / otherBill 中存储了工程量清单 JSON
    const bills = [detail.mainBill, detail.otherBill]
      .filter((b): b is string => Boolean(b))
      .join('')

    if (bills.trim()) {
      billTree.value = buildBillTree(bills)
      if (billTree.value.length > 0) {
        ElMessage.success(`已加载 ${billTree.value.reduce(
          (sum, n) => sum + countLeaves(n), 0
        )} 条工程量清单`)
      }
    }
  }
  catch {
    // 无数据时保持 billTree 为空
  }
}

function countLeaves(node: BillNode): number {
  if (node.isLeaf) return 1
  return (node.children ?? []).reduce((sum, c) => sum + countLeaves(c), 0)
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

/** 解析单个坐标点 "(x, y)" 或 "x,y" */
function parseSingleCenter(center: string): [number, number] | null {
  const trimmed = center.trim()
  const match = trimmed.match(/^[\(\s]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\)\s]*$/)
  if (!match) return null
  const x = parseFloat(match[1])
  const y = parseFloat(match[2])
  if (isNaN(x) || isNaN(y)) return null
  return [x, y]
}

/** 解析两个坐标点 "(x1, y1), (x2, y2)" */
function parseDualCenter(center: string): [{ x: number; y: number }, { x: number; y: number }] | null {
  const trimmed = center.trim()
  const match = trimmed.match(
    /^[\(\s]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\)\s]*[\s,]+[\(\s]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\)\s]*$/,
  )
  if (!match) return null
  const x1 = parseFloat(match[1])
  const y1 = parseFloat(match[2])
  const x2 = parseFloat(match[3])
  const y2 = parseFloat(match[4])
  if (isNaN(x1) || isNaN(y1) || isNaN(x2) || isNaN(y2)) return null
  return [{ x: x1, y: y1 }, { x: x2, y: y2 }]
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
