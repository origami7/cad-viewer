/**
 * 日志分组逻辑
 *
 * - initLogs：level=0 且无 stepId 的初始化日志
 * - stepLogGroups：每个非 pending 步骤对应一条最新 level=2 日志
 *   每个 LogGroup 的 subSteps 字段携带该步骤下的子进程状态
 */

import { computed } from 'vue'
import type { CalculationStep, LogGroup, SubTaskLog, SubStep } from '@/types/chat-sidebar'

export function useLogGroups(
  liveSteps: () => CalculationStep[],
  logs: () => SubTaskLog[],
  subStepStatusMap: () => Record<number, Record<string, SubStep>>,
) {
  const initLogs = computed(() =>
    logs().filter((l) => l.level === 0 && !l.stepId),
  )

  const stepLogGroups = computed((): LogGroup[] => {
    const subMap = subStepStatusMap()
    return liveSteps()
      .filter((row) => row.status !== 'pending')
      .map((row) => {
        const matched = logs()
          .filter((l) => l.stepId === row.id && l.level === 2)
          .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
        const subSteps = Object.values(subMap[row.id] ?? {})
        return {
          id: row.id,
          name: row.name,
          status: row.status,
          logs: matched.slice(0, 1),
          subSteps,
        }
      })
  })

  return { initLogs, stepLogGroups }
}
