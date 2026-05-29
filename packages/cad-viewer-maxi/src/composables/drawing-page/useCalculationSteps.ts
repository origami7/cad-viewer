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

const STEP_DEFINITIONS: Omit<CalculationStep, 'percentage' | 'status' | 'startTime'>[] = [
  { id: 'drawing-split',            name: '预处理',         timeWindow: 0, estimatedDuration: 140 },
  { id: 'circuit_detection_node',  name: '主体构件识别',     timeWindow: 0, estimatedDuration: 60  },
  { id: 'inference-property',       name: '属性规格推理',    timeWindow: 0, estimatedDuration: 120 },
  { id: 'other-component-complete', name: '其他构件生成',    timeWindow: 0, estimatedDuration: 120 },
]

// ─── Composable ────────────────────────────────────────────────────────────────

export function useCalculationSteps(
  liveSteps: () => CalculationStep[],
  onTaskComplete?: () => void,
) {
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

  // 预处理行监听 drawing-split 节点
  const PRE_NODES = ['drawing-split']

  const resolvedRows = computed<CalculationStep[]>(() =>
    STEP_DEFINITIONS.map((def) => {
      const live =
        def.id === 'drawing-pre'
          ? liveSteps().find((s) => PRE_NODES.includes(s.id))
          : liveSteps().find((s) => s.id === def.id)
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
