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
import type {
  CalculationStep,
  SubTaskLog,
  StepStatus,
  BillNode,
  SubStep,
} from '@/types/chat-sidebar'
import { STEP_DEFINITIONS, deriveStatus } from './useCalculationSteps'

// ─── 常量 ─────────────────────────────────────────────────────────────────────

const POLL_INTERVAL = 15000
const COMPONENT_POLL_INTERVAL = 10000
const MAX_RETRIES = 3

// ─── 步骤文案 ─────────────────────────────────────────────────────────────────

const STEP_LOG_MESSAGES: Record<number, string> = {
  1: '图纸划分：正在进行楼层信息读取、图纸分割、自动定位，请稍后',
  2: '构件识别：正在进行设备、管道、立管识别，请稍后',
  3: '属性规格推理：正在进行设备、管道的属性规格推理，请稍后',
  4: '其他构件生成：正在进行支架、套管等零星构件的推理，请稍后',
}

const STEP_SUCCESS_MESSAGES: Record<number, string> = {
  1: '图纸划分：楼层信息读取成功，图纸分割和自动定位成功，下一步进行构件识别。',
  2: '构件识别：设备识别成功，管道识别成功，立管识别成功，下一步进行属性规格的推理。',
  3: '属性规格推理：设备规格推理成功，管道属性推理成功，立管构建成功，下一步进行其他构件生成。',
  4: '其他构件生成：管件、支架、套管等推理成功。',
}

// ─── 子步骤定义 ─────────────────────────────────────────────────────────────────

const SUB_STEP_DEFINITIONS: Record<number, { id: string; name: string }[]> = {
  1: [
    { id: 'format-convert',    name: '格式转化' },
    { id: 'drawing-clean',    name: '图纸清洗' },
    { id: 'drawing-partition', name: '图纸划分' },
    { id: 'auto-location',    name: '自动定位' },
  ],
}

// ─── Composable ────────────────────────────────────────────────────────────────

export function useCalculationTask() {
  // ─── 响应式状态 ─────────────────────────────────────────────────────────

  const steps = ref<CalculationStep[]>([])
  const logs = ref<SubTaskLog[]>([])
  const billTree = ref<BillNode[]>([])
  const componentData = ref<ProjectComponentResponse | null>(null)
  const billLoading = ref(false)
  /** 所有后端节点状态映射（后端节点 id → 状态码），供 useCalculationSteps 推导步骤状态 */
  const nodeStatusMap = ref<Record<string, string>>({})
  /** 子步骤状态映射：stepId(number) → subStepId(string) → SubStep */
  const subStepStatusMap = ref<Record<number, Record<string, SubStep>>>({})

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

  // ─── 子步骤模拟 ───────────────────────────────────────────────────────────

  /** 每个 running 步骤的子步骤推进定时器 */
  const subStepTimers: Record<number, ReturnType<typeof setTimeout>> = {}

  /**
   * 推进某个步骤下的子步骤序列：
   * pending → running(1个) → completed → running(下一个) → ... → completed(全部)
   * 最后一个子步骤保持 running，直到后端真正完成该步骤。
   */
  function advanceSubSteps(stepId: number) {
    const defs = SUB_STEP_DEFINITIONS[stepId]
    if (!defs || defs.length === 0) return

    // 初始化子步骤状态（如果尚未初始化）
    if (!subStepStatusMap.value[stepId]) {
      subStepStatusMap.value = {
        ...subStepStatusMap.value,
        [stepId]: Object.fromEntries(defs.map((d) => [d.id, { id: d.id, name: d.name, status: 'pending' as const }])),
      }
    }

    const current = subStepStatusMap.value[stepId]
    const pending = defs.find((d) => current[d.id].status === 'pending')
    const running = defs.find((d) => current[d.id].status === 'running')
    const isLast = running ? defs.indexOf(running) === defs.length - 1 : false

    // 如果最后一个子步骤已经在 running，不再自动推进
    if (isLast) return

    // 找到一个 pending 的子步骤，改为 running
    if (pending) {
      subStepStatusMap.value = {
        ...subStepStatusMap.value,
        [stepId]: {
          ...current,
          [pending.id]: { ...current[pending.id], status: 'running' },
        },
      }

      // 随机 800~1500ms 后完成该子步骤（最后一个除外）
      const delay = 800 + Math.random() * 700
      subStepTimers[stepId] = setTimeout(() => {
        subStepStatusMap.value = {
          ...subStepStatusMap.value,
          [stepId]: {
            ...subStepStatusMap.value[stepId],
            [pending!.id]: { ...current[pending!.id], status: 'completed' },
          },
        }
        // 继续推进下一个
        advanceSubSteps(stepId)
      }, delay)
    }
  }

  /**
   * 停止某个步骤的子步骤推进
   */
  function stopSubStepTimer(stepId: number) {
    if (subStepTimers[stepId] !== undefined) {
      clearTimeout(subStepTimers[stepId])
      delete subStepTimers[stepId]
    }
  }

  /**
   * 当步骤完成（completed / failed）时，重置其子步骤状态
   */
  function resetSubSteps(stepId: number) {
    stopSubStepTimer(stepId)
    const newMap = { ...subStepStatusMap.value }
    delete newMap[stepId]
    subStepStatusMap.value = newMap
  }

  /** drawing-split 完成后触发，通知外部加载图纸列表 */
  let _onCanvasReady: (() => void) | null = null

  function setOnCanvasReady(cb: () => void) {
    _onCanvasReady = cb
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

  // ─── 步骤同步 ───────────────────────────────────────────────────────────

  /**
   * 根据后端 details 批量构建 steps.value。
   * 每个后端节点状态写入 steps 中对应步骤的 backendNodeStatus 字段；
   * 步骤的最终 status 由 deriveStatus() 根据 backendNodes 推导得出。
   *
   * 同时维护 logs：仅在状态首次进入 running/completed/failed 时追加/更新一条日志。
   */
  function syncSteps(details: ProjectWorkflowDetail[]) {
    const nodeMap: Record<string, string> = {}
    for (const d of details) {
      if (d.node) nodeMap[d.node] = d.status
    }

    nodeStatusMap.value = nodeMap

    const prevSteps = steps.value

    const newSteps: CalculationStep[] = STEP_DEFINITIONS.map((def) => {
      const nodes = def.backendNodes!
      const statuses = nodes
        .map((n) => (nodeMap[n] as '0' | '1' | '2' | '3') ?? '0')

      const derived: StepStatus =
        statuses.length > 0 ? deriveStatus(statuses) : 'pending'

      const prev = prevSteps.find((s) => s.id === def.id)
      const prevStatus = prev?.status

    return {
      ...def,
      percentage: derived === 'completed' ? 100 : prev?.percentage ?? 0,
      status: derived,
      startTime:
        derived === 'running' && prevStatus !== 'running'
          ? Date.now()
          : prev?.startTime,
    }
    })

    steps.value = newSteps

    for (const step of newSteps) {
      const prev = prevSteps.find((s) => s.id === step.id)
      const prevStatus = prev?.status
      const existing = logs.value.find((l) => l.stepId === step.id && l.level === 2)

      if (step.status === 'running' && prevStatus !== 'running') {
        // 启动子步骤模拟
        if (SUB_STEP_DEFINITIONS[step.id]) {
          advanceSubSteps(step.id)
        }
        if (!existing) {
          logs.value = [
            ...logs.value,
            {
              title: STEP_LOG_MESSAGES[step.id] ?? '',
              type: 'loading',
              level: 2,
              timestamp: new Date().toISOString(),
              stepId: step.id,
            },
          ]
        }
      }
      else if (step.status === 'completed' && prevStatus !== 'completed') {
        resetSubSteps(step.id)
        const msg = STEP_SUCCESS_MESSAGES[step.id] ?? ''
        if (!existing) {
          logs.value = [
            ...logs.value,
            {
              title: msg,
              type: 'success',
              level: 2,
              timestamp: new Date().toISOString(),
              stepId: step.id,
            },
          ]
        }
        else {
          const arr = [...logs.value]
          const idx = arr.indexOf(existing)
          arr[idx] = { ...arr[idx], type: 'success', title: msg }
          logs.value = arr
        }
        if (step.id === 1 && !canvasReadyCalled) {
          canvasReadyCalled = true
          _onCanvasReady?.()
        }
      }
      else if (step.status === 'failed' && prevStatus !== 'failed') {
        resetSubSteps(step.id)
        const errMsg = '该步骤执行失败'
        if (!existing) {
          logs.value = [
            ...logs.value,
            {
              title: errMsg,
              type: 'error',
              level: 2,
              timestamp: new Date().toISOString(),
              stepId: step.id,
            },
          ]
        }
        else {
          const arr = [...logs.value]
          const idx = arr.indexOf(existing)
          arr[idx] = { ...arr[idx], type: 'error', title: errMsg }
          logs.value = arr
        }
      }
    }
  }

  // ─── 主轮询 ─────────────────────────────────────────────────────────────

  async function _poll(projectId: number) {
    if (aborted) return

    try {
      const detail = await getProjectDetails(projectId)
      retryCount = 0

      // 批量同步步骤状态
      syncSteps(detail.details)

      // 构建节点状态映射，供后续判断使用
      const nodeMap: Record<string, string> = {}
      for (const d of detail.details) {
        if (d.node) nodeMap[d.node] = d.status
      }

      const mainStepIds = STEP_DEFINITIONS.map((s) => s.id)
      const allMainDone = mainStepIds.every((stepId) => {
        const def = STEP_DEFINITIONS.find((s) => s.id === stepId)!
        const nodes = def.backendNodes!
        return nodes.every((n) => nodeMap[n] === '1')
      })
      const hasFailed = detail.details.some((d) => d.status === '3')

      // circuit_detection_node 进入 completed 时启动 getComponent 独立轮询
      const circuitCompleted = (nodeMap['circuit_detection_node'] ?? '0') === '1'
      if (circuitCompleted && !componentPollStarted && !componentPollDone) {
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
    nodeStatusMap,
    subStepStatusMap,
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
