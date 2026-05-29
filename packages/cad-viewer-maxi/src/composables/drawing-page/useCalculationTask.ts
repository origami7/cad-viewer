/**
 * 算量流程状态与轮询调度
 *
 * 集中管理：
 * - 步骤（steps）/ 日志（logs）的响应式状态
 * - getProjectDetails 轮询（每 15s），驱动 steps/logs 更新
 * - getComponent 独立轮询（每 10s），在 circuit_detection_node 完成后启动
 * - canvasReady 回调（drawing-split 完成后触发一次）
 */

import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getProjectDetails, getComponent } from '@/api/project'
import type {
  ProjectWorkflowDetail,
  ProjectComponentResponse,
} from '@/api/project'
import type { CalculationStep, SubTaskLog, StepStatus, BillNode } from '@/types/chat-sidebar'
import { STEP_DEFINITIONS } from './useCalculationSteps'

// ─── 常量 ─────────────────────────────────────────────────────────────────────

const POLL_INTERVAL = 15000
const COMPONENT_POLL_INTERVAL = 10000
const MAX_RETRIES = 3

// ─── 状态映射 ─────────────────────────────────────────────────────────────────

function backendStatusToPercentage(status: string): number {
  return status === '1' ? 100 : 0
}

function backendStatusToStepStatus(status: string): StepStatus {
  if (status === '1') return 'completed'
  if (status === '2') return 'running'
  if (status === '3') return 'failed'
  return 'pending'
}

// ─── 步骤文案 ─────────────────────────────────────────────────────────────────

const STEP_LOG_MESSAGES: Record<string, string> = {
  'drawing-split':           '图纸划分：正在进行楼层信息读取、图纸分割、自动定位，请稍后',
  'circuit_detection_node': '构件识别：正在进行设备、管道、立管识别，请稍后',
  'inference-property':     '属性规格推理：正在进行设备、管道的属性规格推理，请稍后',
  'other-component-complete':'其他构件生成：正在进行支架、套管等零星构件的推理，请稍后',
}

const STEP_SUCCESS_MESSAGES: Record<string, string> = {
  'drawing-split':           '图纸划分：楼层信息读取成功，图纸分割和自动定位成功，下一步进行构件识别。',
  'circuit_detection_node': '构件识别：设备识别成功，管道识别成功，立管识别成功，下一步进行属性规格的推理。',
  'inference-property':     '属性规格推理：设备规格推理成功，管道属性推理成功，立管构建成功，下一步进行其他构件生成。',
  'other-component-complete':'其他构件生成：管件、支架、套管等推理成功。',
}

// ─── Composable ────────────────────────────────────────────────────────────────

export function useCalculationTask() {
  // ─── 响应式状态 ─────────────────────────────────────────────────────────

  const steps = ref<CalculationStep[]>([])
  const logs = ref<SubTaskLog[]>([])
  const billTree = ref<BillNode[]>([])
  const componentData = ref<ProjectComponentResponse | null>(null)
  const billLoading = ref(false)

  // ─── 轮询控制变量（模块闭包内，不泄漏） ─────────────────────────────────

  let pollTimer: ReturnType<typeof setTimeout> | null = null
  let retryCount = 0
  let aborted = false
  let initLogTimer: ReturnType<typeof setTimeout> | null = null
  let canvasReadyCalled = false

  // 独立 getComponent 轮询
  let componentPollTimer: ReturnType<typeof setTimeout> | null = null
  let componentPollStarted = false
  let componentPollDone = false

  // ─── 回调（由外部注册） ─────────────────────────────────────────────────

  /** drawing-split 完成后触发，通知外部加载图纸列表 */
  let _onCanvasReady: (() => void) | null = null

  function setOnCanvasReady(cb: () => void) {
    _onCanvasReady = cb
  }

  // ─── 步骤更新 ───────────────────────────────────────────────────────────

  function applyStepUpdate(
    stepId: string,
    percentage: number,
    info: string | undefined,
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
      startTime:
        status === 'running' && existing?.status !== 'running'
          ? Date.now()
          : existing?.startTime,
    }

    if (idx >= 0) arr[idx] = entry
    else arr.push(entry)

    steps.value = arr

    // ── 日志管理 ──────────────────────────────────────────────────────────

    const logTitle = info ?? STEP_LOG_MESSAGES[stepId] ?? ''
    const existingIdx = logs.value.findIndex((l) => l.stepId === stepId && l.level === 2)

    if (status === 'running') {
      if (existingIdx === -1) {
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
      else if (info) {
        const arr2 = [...logs.value]
        arr2[existingIdx] = { ...arr2[existingIdx], title: info }
        logs.value = arr2
      }
    }
    else if (status === 'completed') {
      const successMsg = STEP_SUCCESS_MESSAGES[stepId] ?? info ?? logTitle
      if (existingIdx === -1) {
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
        const arr2 = [...logs.value]
        arr2[existingIdx] = { ...arr2[existingIdx], type: 'success', title: successMsg }
        logs.value = arr2
      }
    }
    else if (status === 'failed') {
      const errorMsg = info ?? '该步骤执行失败'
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
        const arr2 = [...logs.value]
        arr2[existingIdx] = { ...arr2[existingIdx], type: 'error', title: errorMsg }
        logs.value = arr2
      }
    }

    // drawing-split 完成时触发 canvasReady（仅一次）
    if (stepId === 'drawing-split' && status === 'completed' && !canvasReadyCalled) {
      canvasReadyCalled = true
      _onCanvasReady?.()
    }
  }

  // ─── getComponent 独立轮询 ─────────────────────────────────────────────

  function abortComponentPoll() {
    if (componentPollTimer !== null) {
      clearTimeout(componentPollTimer)
      componentPollTimer = null
    }
    billLoading.value = false
  }

  async function pollComponentUntilDone(projectId: number) {
    if (componentPollDone || aborted) return

    try {
      const raw = await getComponent(projectId)
      componentData.value = raw
      billTree.value = buildBillTreeFromComponent(raw)

      if (raw.status === 1) {
        componentPollDone = true
        billLoading.value = false
        abortComponentPoll()
        console.log('[useCalculationTask] getComponent 完成（status=1）')
        return
      }

      if (!aborted) {
        componentPollTimer = setTimeout(() => pollComponentUntilDone(projectId), COMPONENT_POLL_INTERVAL)
      }
    }
    catch (err) {
      console.warn('[useCalculationTask] getComponent 轮询失败:', err)
      if (!aborted) {
        componentPollTimer = setTimeout(() => pollComponentUntilDone(projectId), COMPONENT_POLL_INTERVAL)
      }
    }
  }

  // ─── 主轮询 ─────────────────────────────────────────────────────────────

  async function _poll(projectId: number) {
    if (aborted) return

    try {
      const detail = await getProjectDetails(projectId)
      retryCount = 0

      detail.details.forEach((d: ProjectWorkflowDetail) => {
        if (d.node) {
          applyStepUpdate(
            d.node,
            backendStatusToPercentage(d.status),
            d.info ?? undefined,
            backendStatusToStepStatus(d.status),
          )
        }
      })

      const mainStepIds = STEP_DEFINITIONS.map((s) => s.id)
      const allMainDone = mainStepIds.every((stepId) => {
        const found = detail.details.find((d: ProjectWorkflowDetail) => d.node === stepId)
        return found ? found.status === '1' : false
      })
      const hasFailed = detail.details.some((d: ProjectWorkflowDetail) => d.status === '3')

      // circuit_detection_node 进入 completed 时启动 getComponent 独立轮询
      const componentStep = detail.details.find((d: ProjectWorkflowDetail) => d.node === 'circuit_detection_node')
      const componentCompleted = componentStep?.status === '1'

      if (componentCompleted && !componentPollStarted && !componentPollDone) {
        componentPollStarted = true
        billLoading.value = true
        pollComponentUntilDone(projectId)
      }

      if (allMainDone && !componentPollDone) {
        componentPollDone = true
        abortComponentPoll()
      }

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

  // ─── 对外控制函数 ───────────────────────────────────────────────────────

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

  /** 初始化 steps / logs（首次发送时调用） */
  function seedProgress(projectName?: string) {
    steps.value = STEP_DEFINITIONS.map((def) => ({
      ...def,
      percentage: 0,
      status: 'pending' as StepStatus,
    }))
    logs.value = [
      {
        title: `图纸读取成功，下一步开始进行${projectName || '本项目'}的计量。`,
        type: 'loading',
        level: 0,
        timestamp: new Date().toISOString(),
      },
    ]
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

  // ─── 树构建 ─────────────────────────────────────────────────────────────

  /**
   * 将 getComponent 接口返回的构件清单转换为 BillNode 树
   * 结构：Building → Floor → ComponentType → Leaf
   */
  function buildBillTreeFromComponent(data: ProjectComponentResponse): BillNode[] {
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

      // 同楼层名可能重复出现，按 name 合并去重，保留有数据的那个
      const floorMap = new Map<string, typeof building.floorDtos[0]>()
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
            const parts = [
              item.componentName ? item.componentName.replace(/^VALUE_/, '') : '',
              item.specification ?? '',
              item.material ?? '',
            ].filter(Boolean)
            const displayName = parts.join(' ')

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
                floorName,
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

  return {
    // 状态
    steps,
    logs,
    billTree,
    componentData,
    billLoading,
    // 控制
    startPolling,
    abortPolling,
    seedProgress,
    // 回调注册
    setOnCanvasReady,
    // 树构建（导出供外部使用）
    buildBillTreeFromComponent,
  }
}
