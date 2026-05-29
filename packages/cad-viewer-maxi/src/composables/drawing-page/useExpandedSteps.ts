/**
 * 步骤面板展开状态管理
 *
 * - 内部维护 Set<number>，记录已展开步骤的索引
 * - 监听 steps status 变化，自动展开/收起对应面板
 * - 导出 toggleStep 供子组件触发
 */

import { reactive, watch } from 'vue'
import type { CalculationStep } from '@/types/chat-sidebar'

export function useExpandedSteps(steps: () => CalculationStep[]) {
  const expandedSteps = reactive(new Set<number>())

  function toggleStep(index: number) {
    if (expandedSteps.has(index)) expandedSteps.delete(index)
    else expandedSteps.add(index)
  }

  watch(
    () => steps().map((s) => s.status),
    (newStatuses, oldStatuses) => {
      if (!newStatuses) return
      newStatuses.forEach((status, idx) => {
        if (status === 'running') {
          expandedSteps.add(idx)
          if (idx > 0 && oldStatuses?.[idx - 1] === 'completed') {
            expandedSteps.delete(idx - 1)
          }
        }
        else if (status === 'completed' || status === 'failed') {
          expandedSteps.add(idx)
        }
      })
    },
    { deep: true },
  )

  return { expandedSteps, toggleStep }
}
