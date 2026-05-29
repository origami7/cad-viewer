/**
 * 日志分组逻辑
 *
 * - initLogs：level=0 且无 stepId 的初始化日志
 * - stepLogGroups：每个非 pending 步骤对应一条最新 level=2 日志
 */

import { computed } from 'vue'
import type { CalculationStep, LogGroup, SubTaskLog } from '@/types/chat-sidebar'

export function useLogGroups(
  liveSteps: () => CalculationStep[],
  logs: () => SubTaskLog[],
) {
  const initLogs = computed(() =>
    logs().filter((l) => l.level === 0 && !l.stepId),
  )

  const stepLogGroups = computed((): LogGroup[] => {
    return liveSteps()
      .filter((row) => row.status !== 'pending')
      .map((row) => {
        const matched = logs()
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

  return { initLogs, stepLogGroups }
}
