<template>
  <div class="drawing-page">
    <!-- 左侧：对话与进度侧边栏 -->
    <ChatSidebar
      :messages="messages"
      :steps="steps"
      :logs="logs"
      :input-text="inputText"
      :input-file="inputFile"
      @back="handleBack"
      @send="handleSend"
      @upload="handleUploadClick"
      @remove-file="handleRemoveFile"
      @update:input-text="inputText = $event"
    />

    <!-- 中间：工程量清单侧边栏 -->
    <ChecklistSidebar
      v-model:collapsed="sidebarCollapsed"
      :tree-data="billTree"
      @node-select="handleNodeSelect"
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
        <el-button size="small" type="warning" @click="testGetCanvas79">
          调试 getCanvas(79)
        </el-button>
        <el-button size="small" type="info" @click="testGetComponent79">
          调试 getComponent(79)
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  AcApDocManager,
  AcEdCommandStack,
  AcEdOpenMode,
} from '@mlightcad/cad-simple-viewer'
import { MlCadViewer } from '@mlightcad/cad-viewer'
import { ElMessage } from 'element-plus'
import { onUnmounted, ref } from 'vue'
import { AcApQuitCmd } from '../commands'
import ChatSidebar from '../components/drawing-page/ChatSidebar.vue'
import ChecklistSidebar, {
  type BillNode,
} from '../components/drawing-page/ChecklistSidebar.vue'
import type {
  CalculationStep,
  ChatMessage,
  StepStatus,
  SubTaskLog,
} from '../components/drawing-page/ChatSidebar.vue'
import type { CanvasDto, ProjectCanvasResponse } from '../api/project'
import {
  createBBox,
  clearAllBBoxes,
  createLine,
  clearAllLines,
  createLocationMarker,
  clearAllLocationMarkers,
} from '../composables/drawing-page'
import { getCanvas, getComponent, getProjectDetails } from '../api/project'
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

const inputText = ref('')

// ─── 工程量清单树（由算量流程完成后填充） ──────────────────────────────────
const billTree = ref<BillNode[]>([])
const componentData = ref<import('../api/project').ProjectComponentResponse | null>(null)

/** 根据 ProjectDetail.mainBill / ProjectRecord.otherBill JSON 构造树 */
function buildBillTree(billJson: string): BillNode[] {
  try {
    const raw = JSON.parse(billJson)
    return parseBillArray(raw)
  }
  catch {
    return getMockBillTree()
  }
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
              componentType: item.componentType,
              specification: item.specification ?? '',
              material: item.material ?? '',
              unit: item.unit ?? '',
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

/** 演示用 Mock 树（API 返回前占位） */
function getMockBillTree(): BillNode[] {
  return [
    {
      id: 'sys-1',
      name: '给排水系统',
      level: 0,
      isLeaf: false,
      children: [
        {
          id: 'cat-1-1',
          name: '管道',
          level: 1,
          isLeaf: false,
          children: [
            {
              id: 'comp-1-1-1',
              name: 'DN50  PPR给水管',
              quantity: 125.6,
              unit: 'm',
              level: 2,
              isLeaf: true,
              properties: {
                spec:     'DN50',
                formula:  '250 + 380 + 125',
                system:   '给排水系统',
                material: 'PPR',
                layer:    'PLUMBING_WATER',
              },
            },
            {
              id: 'comp-1-1-2',
              name: 'DN25  PPR热水管',
              quantity: 88.4,
              unit: 'm',
              level: 2,
              isLeaf: true,
              properties: {
                spec:     'DN25',
                formula:  '88.4',
                system:   '给排水系统',
                material: 'PPR',
                layer:    'PLUMBING_HOT',
              },
            },
          ],
        },
        {
          id: 'cat-1-2',
          name: '阀门',
          level: 1,
          isLeaf: false,
          children: [
            {
              id: 'comp-1-2-1',
              name: 'DN50  闸阀',
              quantity: 4,
              unit: '个',
              level: 2,
              isLeaf: true,
              properties: {
                spec:     'DN50',
                formula:  '4',
                system:   '给排水系统',
                material: '铜',
                layer:    'PLUMBING_VALVE',
              },
            },
          ],
        },
      ],
    },
    {
      id: 'sys-2',
      name: '电气系统',
      level: 0,
      isLeaf: false,
      children: [
        {
          id: 'cat-2-1',
          name: '电线管',
          level: 1,
          isLeaf: false,
          children: [
            {
              id: 'comp-2-1-1',
              name: 'PC20  照明线路',
              quantity: 320.5,
              unit: 'm',
              level: 2,
              isLeaf: true,
              properties: {
                spec:     'PC20',
                formula:  '320.5',
                system:   '电气系统',
                material: 'PVC',
                layer:    'ELECTRIC_WIRE',
              },
            },
          ],
        },
      ],
    },
  ]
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
let componentIdentifyFinalCalled = false

/** Fixed 5-step plan; rows appear even when not yet started */
const STEP_DEFINITIONS: Omit<CalculationStep, 'percentage' | 'status'>[] = [
  { id: 'drawing-pre',             name: '预处理',        timeWindow: 0, estimatedDuration: 20  },
  { id: 'drawing-split',           name: '图纸划分',      timeWindow: 0, estimatedDuration: 120 },
  { id: 'component-identify',      name: '构件识别',      timeWindow: 0, estimatedDuration: 60  },
  { id: 'inference-property',      name: '属性规格推理',  timeWindow: 0, estimatedDuration: 120 },
  { id: 'other-component-complete',name: '其他构件生成',  timeWindow: 0, estimatedDuration: 120 },
]

/** 后端 node 值直接映射为前端 step id（一一对应） */
const backendNodeToStepId: Record<string, string> = {
  'drawing-pre':            'drawing-pre',
  'drawing-split':         'drawing-split',
  'component-identify':     'component-identify',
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
  componentIdentifyFinalCalled = false
  _poll(projectId)
}

function abortPolling() {
  aborted = true
  if (pollTimer !== null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

/**
 * 直接更新 steps / logs 状态（替代旧的 updateProgress 模式），
 * 由父组件驱动，ChatSidebar 纯响应式展示。
 */
/** 各步骤进行中的文案 */
const STEP_LOG_MESSAGES: Record<string, string> = {
  'drawing-pre':             '图纸预处理：正在进行图纸清洗、渲染、格式转化，请稍后...',
  'drawing-split':           '图纸划分：正在进行楼层信息读取、图纸分割、自动定位，请稍后...',
  'component-identify':     '构件识别：正在进行设备、管道、立管识别，请稍后...',
  'inference-property':     '属性规格推理：正在进行设备、管道的属性规格推理，请稍后...',
  'other-component-complete': '其他构件生成：正在进行...',
}

function applyStepUpdate(
  stepId: string,
  percentage: number,
  _subTaskMessage: string | undefined,
  status: StepStatus,
) {
  const arr = [...steps.value]
  const idx = arr.findIndex((s) => s.id === stepId)

  const stepDef = STEP_DEFINITIONS.find((d) => d.id === stepId)
  const entry: CalculationStep = {
    id: stepId,
    name: stepDef?.name ?? stepId,
    timeWindow: stepDef?.timeWindow ?? 0,
    estimatedDuration: stepDef?.estimatedDuration ?? 20,
    percentage,
    status,
    startTime: status === 'running' && idx === -1 ? Date.now() : undefined,
  }

  if (idx >= 0) {
    arr[idx] = entry
  }
  else {
    arr.push(entry)
  }

  steps.value = arr

  // 步骤变为 running 时注入对应文案（带上 stepId 标签以便按标签匹配）
  if (status === 'running') {
    const msg = STEP_LOG_MESSAGES[stepId]
    if (msg) {
      // 先检查该步骤是否已有日志，如有则不再追加（避免轮询重复推入）
      const alreadyHas = logs.value.some((l) => l.stepId === stepId && l.level === 2)
      if (!alreadyHas) {
        logs.value = [
          ...logs.value,
          {
            title: msg,
            type: 'loading',
            level: 2,
            timestamp: new Date().toISOString(),
            stepId,
          },
        ]
      }
    }
  }
  // 步骤变为 completed 时将对应 stepId 的 loading 日志改为 success
  else if (status === 'completed') {
    const arr2 = logs.value.map((l) =>
      l.stepId === stepId && l.type === 'loading' && l.level === 2
        ? { ...l, type: 'success' as const }
        : l,
    )
    logs.value = arr2
  }

  // drawing-split 完成时触发 getCanvas
  if (stepId === 'drawing-split' && status === 'completed') {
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

    // ─── 构件清单轮询 ───────────────────────────────────────────────────
    const componentStep = detail.details.find((d) => d.node === 'component-identify')
    const componentRunning = componentStep?.status === '2'
    const componentCompleted = componentStep?.status === '1'

    if (componentRunning || (componentCompleted && !componentIdentifyFinalCalled)) {
      const raw = await getComponent(projectId)
      componentData.value = raw
      billTree.value = buildBillTreeFromComponent(raw)
      if (componentCompleted && !componentIdentifyFinalCalled) {
        componentIdentifyFinalCalled = true
        console.log('[DEBUG] getComponent final result:', componentData.value)
      }
    }
    // ─── 构件清单轮询结束 ───────────────────────────────────────────────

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

// 进入页面时从 store 同步 inputText
const initializeFromStore = () => {
  if (store.inputText && store.projectId !== null) {
    // 推入用户消息
    messages.value.push({ role: 'user', text: store.inputText })
    // 推入 AI 进度占位消息
    messages.value.push({
      role: 'ai',
      text: '正在进行工程量计算，请稍候...',
      isProgress: true,
    })
    seedProgress()
    startPolling(store.projectId)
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

const testGetCanvas79 = async () => {
  try {
    ElMessage.info('正在请求 getCanvas(79)...')
    const result = await getCanvas(79)
    canvasList.value = result.list
    dwg2dxfUrl.value = result.dwg2dxfUrl ?? ''
    renderPicFrameBBoxes(result.list)
    ElMessage.success(`getCanvas(79) 返回 ${result.list.length} 张图纸`)
  }
  catch (err) {
    ElMessage.error((err as Error).message || 'getCanvas(79) 请求失败')
    console.error('[DEBUG] getCanvas(79) error:', err)
  }
}

const testGetComponent79 = async () => {
  try {
    ElMessage.info('正在请求 getComponent(79)...')
    const result = await getComponent(79)
    console.log('[DEBUG] getComponent(79) result:', JSON.stringify(result, null, 2))
    componentData.value = result
    billTree.value = buildBillTreeFromComponent(result)
    ElMessage.success(
      result.status === 1
        ? `构件清单已生成，共 ${result.buildings.length} 个楼栋`
        : '构件清单生成中，暂无数据',
    )
  }
  catch (err) {
    ElMessage.error((err as Error).message || 'getComponent(79) 请求失败')
    console.error('[DEBUG] getComponent(79) error:', err)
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

  // 推入用户消息
  messages.value.push({
    role: 'user',
    fileName: inputFile.value?.name,
    text: inputText.value,
  })

  // 推入 AI 进度占位消息（isProgress 触发 ChatSidebar 渲染进度表和日志流）
  messages.value.push({
    role: 'ai',
    text: '正在进行工程量计算，请稍候...',
    isProgress: true,
  })

  seedProgress()

  // projectId 来自 createProject，由 App.vue 存入 store
  if (store.projectId !== null) {
    startPolling(store.projectId)
  }

  // Clear input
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
    else {
      // 无真实数据时使用 Mock 树供演示
      billTree.value = getMockBillTree()
    }
  }
  catch {
    billTree.value = getMockBillTree()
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
