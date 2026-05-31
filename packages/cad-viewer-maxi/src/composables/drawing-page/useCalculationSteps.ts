/**
 * 计量步骤状态管理
 *
 * - 将后端推送的 steps（partial，覆盖部分步骤）合并到 STEP_DEFINITIONS
 * - 对 running 步骤以 requestAnimationFrame 模拟进度动画 0 → 90%
 * - 提供 allStepsCompleted、overallPercentage、etaDisplay 等派生状态
 */

import { computed, reactive, watch, onMounted, onUnmounted } from 'vue'
import type { CalculationStep, StepStatus } from '@/types/chat-sidebar'

// ─── 常量 ─────────────────────────────────────────────────────────────────────

const ANIM_TARGET = 90

// 后端原始状态码
export type BackendStatus = '0' | '1' | '2' | '3'

/**
 * 从一组后端节点状态推导前端步骤状态。
 * 优先级规则（从高到低）：
 *   1. failed   ：任一节点为 '3' → failed
 *   2. running  ：任一节点为 '2'（RUNNING）→ running
 *   3. completed：所有节点均为 '1'（COMPLETE）→ completed
 *   4. pending  ：所有节点均为 '0'（WAIT）→ pending
 */
export function deriveStatus(statuses: BackendStatus[]): StepStatus {
  if (statuses.length === 0) return 'pending'
  if (statuses.some((s) => s === '3')) return 'failed'
  if (statuses.some((s) => s === '2')) return 'running'
  if (statuses.every((s) => s === '1')) return 'completed'
  return 'pending'
}

export const STEP_DEFINITIONS: Omit<CalculationStep, 'percentage' | 'status' | 'startTime'>[] = [
  {
    id: 1,
    name: '预处理',
    timeWindow: 0,
    estimatedDuration: 140,
    backendNodes: ['drawing-pre', 'drawing-split', 'anchor_detection_node'],
  },
  {
    id: 2,
    name: '主体构件识别',
    timeWindow: 0,
    estimatedDuration: 180,
    backendNodes: ['circuit_detection_node'],
  },
  {
    id: 3,
    name: '属性规格推理',
    timeWindow: 0,
    estimatedDuration: 120,
    backendNodes: ['inference-property', 'search_common_info_node'],
  },
  {
    id: 4,
    name: '其他构件生成',
    timeWindow: 0,
    estimatedDuration: 90,
    backendNodes: ['other-component-complete'],
  },
]

// ─── Composable ────────────────────────────────────────────────────────────────

export function useCalculationSteps(
  liveSteps: () => CalculationStep[],
  /** 外部传入的后端节点状态映射（支持 getter / Ref / 普通对象），供步骤状态推导 */
  nodeStatusMapArg?: unknown,
  onTaskComplete?: () => void,
) {
  /** 如果外部传入了 nodeStatusMap 则使用它；否则从 liveSteps 的 backendNodeStatus 字段收集 */
  const nodeStatusMap = computed<Record<string, string>>(() => {
    if (nodeStatusMapArg !== undefined) {
      let raw: unknown = nodeStatusMapArg
      if (typeof nodeStatusMapArg === 'function') {
        raw = (nodeStatusMapArg as () => unknown)()
      }
      if (raw && typeof raw === 'object' && 'value' in raw) {
        return (raw as { value: Record<string, string> }).value ?? {}
      }
      return (raw as Record<string, string> | null) ?? {}
    }
    // fallback: 从 liveSteps 中收集每个步骤的 backendNodeStatus
    const map: Record<string, string> = {}
    for (const s of liveSteps()) {
      if (s.backendNodeStatus !== undefined) {
        map[String(s.id)] = s.backendNodeStatus
      }
    }
    return map
  })
  /** 每个 running 步骤的模拟进度 */
  const _simProgress = reactive<Record<string, number>>({})

  let _rafId: number | null = null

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
      // 触发 Vue 响应式更新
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

  // ─── 合并行数据 ─────────────────────────────────────────────────────────────

  const resolvedRows = computed<CalculationStep[]>(() => {
    const map = nodeStatusMap.value
    return STEP_DEFINITIONS.map((def) => {
      const nodes = def.backendNodes ?? [def.id]
      const statuses = nodes
        .map((n) => (map[n] ?? '0') as BackendStatus)

      const derived = deriveStatus(statuses)

      const live = liveSteps().find((s) => s.id === def.id)
      const base = live ?? { ...def, percentage: 0, status: derived }

      if (derived === 'running') {
        return { ...base, status: derived, percentage: Math.round(_simProgress[def.id] ?? 0) }
      }
      if (derived === 'completed') {
        return { ...base, status: derived, percentage: 100 }
      }
      return { ...base, status: derived, percentage: 0 }
    })
  })

  const activeStepIndex = computed(() =>
    resolvedRows.value.findIndex((s) => s.status === 'running'),
  )

  const allStepsCompleted = computed(() =>
    resolvedRows.value.every((s) => s.status === 'completed'),
  )

  watch(allStepsCompleted, (done) => {
    if (done) onTaskComplete?.()
  })

  // ─── 总体进度 ───────────────────────────────────────────────────────────────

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

  return {
    resolvedRows,
    activeStepIndex,
    allStepsCompleted,
    overallPercentage,
    etaDisplay,
  }
}
