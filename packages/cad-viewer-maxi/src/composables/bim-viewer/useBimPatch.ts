/**
 * useBimPatch — IFC JSON Patch 管理
 *
 * 职责：收集用户对 JsonTree 的编辑操作，合并去重，提交到后端
 */

import { ref } from 'vue'

import { applyIfcPatch } from '@/api/bim'
import type { IfcChange, PatchOp } from '@/types/bim'

// ─── Helpers ────────────────────────────────────────────────────────────────

const escapeJsonPointer = (segment: string) =>
  segment.replace(/~/g, '~0').replace(/\//g, '~1')

const toPointer = (path: string[]) => '/' + path.map(escapeJsonPointer).join('/')

const joinPointer = (base: string, extra: string[]) => {
  const baseClean = base.replace(/\/+$/, '')
  return baseClean + toPointer(extra)
}

const increasePositionByTenPercent = (value: unknown): unknown => {
  const scaleNumberText = (text: string) =>
    text.replace(/-?\d+(\.\d+)?/g, (match) => {
      const num = Number(match)
      if (Number.isNaN(num)) return match
      const dotIndex = match.indexOf('.')
      const decimals = dotIndex >= 0 ? match.length - dotIndex - 1 : 0
      const scaled = num * 1.1
      if (decimals > 0) return scaled.toFixed(decimals)
      return String(Math.round(scaled))
    })

  if (typeof value === 'number') return value * 1.1
  if (typeof value === 'string') return scaleNumberText(value)
  if (Array.isArray(value)) return value.map((item) => increasePositionByTenPercent(item))
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = increasePositionByTenPercent(item)
    }
    return result
  }
  return value
}

const adjustPositionInData = (value: unknown): unknown => {
  if (!value || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => adjustPositionInData(item))
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (key === '浣嶇疆') {
      result[key] = increasePositionByTenPercent(item)
    } else {
      result[key] = adjustPositionInData(item)
    }
  }
  return result
}

const mergePatches = (patches: PatchOp[]): PatchOp[] => {
  const byPath = new Map<string, PatchOp>()
  const addOps: PatchOp[] = []
  for (const patch of patches) {
    if (patch.op === 'add') {
      addOps.push(patch)
    } else {
      byPath.set(patch.path, patch)
    }
  }
  return [...Array.from(byPath.values()), ...addOps]
}

const mergeIfcChanges = (
  changes: IfcChange[]
): IfcChange[] => {
  const byKey = new Map<string, IfcChange>()
  for (const change of changes) {
    byKey.set(`${change.ifc_id}|${change.field}`, change)
  }
  return Array.from(byKey.values())
}

// ─── Composable ────────────────────────────────────────────────────────────

export interface BimPatchOptions {
  /** IFC 修改后重新加载模型的回调 */
  onReload: () => Promise<void>
}

export function useBimPatch(_options: BimPatchOptions) {
  const pendingPatches = ref<PatchOp[]>([])
  const pendingIfcChanges = ref<IfcChange[]>([])
  const applying = ref(false)

  const onJsonUpdate = (path: string[], value: unknown, selectedData: { json_path?: string; ifc_id?: string } | null) => {
    const basePath = selectedData?.json_path
    if (!basePath) return
    const ifcId = selectedData?.ifc_id
    if (!ifcId) return

    const relativePath = path[0] === 'data' ? path.slice(1) : path
    const field = relativePath[relativePath.length - 1]
    if (!field) return

    const absolutePointer = joinPointer(basePath, relativePath)
    pendingPatches.value.push({ op: 'replace', path: absolutePointer, value })
    pendingIfcChanges.value.push({ ifc_id: ifcId, field, value })
  }

  const onDeleteIfc = (ifcId: string, selectedData: { json_path?: string } | null) => {
    const basePath = selectedData?.json_path
    if (!basePath) return
    pendingPatches.value.push({ op: 'remove', path: basePath })
    pendingIfcChanges.value.push({ ifc_id: ifcId, field: '__delete__', value: true })
  }

  const onCreateIfc = (selectedData: { json_path?: string; ifc_id?: string; data?: unknown } | null) => {
    const basePath = selectedData?.json_path
    const ifcId = selectedData?.ifc_id
    const data = selectedData?.data
    if (!basePath || !ifcId || !data) return

    const lastSlash = basePath.lastIndexOf('/')
    if (lastSlash <= 0) return
    const parentPath = basePath.slice(0, lastSlash)
    const newData = adjustPositionInData(JSON.parse(JSON.stringify(data)))
    pendingPatches.value.push({ op: 'add', path: `${parentPath}/-`, value: newData })
    pendingIfcChanges.value.push({ ifc_id: ifcId, field: '__create__', value: newData })
  }

  const applyPendingChanges = async () => {
    if (pendingPatches.value.length === 0 && pendingIfcChanges.value.length === 0) return

    applying.value = true
    try {
      await applyIfcPatch({
        patch: mergePatches(pendingPatches.value),
        ifc_list: mergeIfcChanges(pendingIfcChanges.value),
      })
      pendingPatches.value = []
      pendingIfcChanges.value = []
    } finally {
      applying.value = false
    }
  }

  const clearPending = () => {
    pendingPatches.value = []
    pendingIfcChanges.value = []
  }

  return {
    pendingPatches,
    pendingIfcChanges,
    applying,
    onJsonUpdate,
    onDeleteIfc,
    onCreateIfc,
    applyPendingChanges,
    clearPending,
  }
}
