/**
 * BIM IFC API 调用层
 */

import { IFC_API_BASE } from '../constants/bim'
import type {
  BimSelectedData,
  FloorInfo,
  FloorsInfoResponse,
  IfcMappingItem,
  IfcPatchRequest,
  IfcPatchResponse,
  IfcSelectRequest,
} from '../types/bim'

// ─── Helpers ────────────────────────────────────────────────────────────────

async function parseBackendError(response: Response): Promise<string> {
  const text = await response.text()
  try {
    const parsed = JSON.parse(text) as { detail?: string }
    if (parsed.detail) return parsed.detail
  } catch {
    // keep plain text
  }
  return text || `${response.status} ${response.statusText}`
}

// ─── Floor Info ────────────────────────────────────────────────────────────

/** 获取后端楼层高程信息 */
export async function fetchFloorsInfo(): Promise<FloorInfo[]> {
  const response = await fetch(`${IFC_API_BASE}/floors-info`)
  if (!response.ok) throw new Error(await parseBackendError(response))
  const payload = (await response.json()) as FloorsInfoResponse
  return (Array.isArray(payload.floors) ? payload.floors : [])
    .filter((item) => typeof item?.elevation === 'number' && Number.isFinite(item.elevation))
    .sort((a, b) => Number(a.elevation) - Number(b.elevation))
}

// ─── System Mapping ────────────────────────────────────────────────────────

/** 获取系统名称列表 */
export async function fetchSystems(): Promise<string[]> {
  try {
    const res = await fetch(`${IFC_API_BASE}/json/systems`)
    if (!res.ok) return []
    const data = (await res.json()) as { systems?: string[] }
    return data.systems || []
  } catch {
    return []
  }
}

/** 获取 IFC 构件 GUID → 系统名 的映射关系 */
export async function fetchIfcMapping(): Promise<IfcMappingItem[]> {
  try {
    const res = await fetch(`${IFC_API_BASE}/ifc/mapping`)
    if (!res.ok) return []
    return (await res.json()) as IfcMappingItem[]
  } catch {
    return []
  }
}

// ─── IFC Selection ─────────────────────────────────────────────────────────

/** 根据构件 GUID 查询完整数据 */
export async function fetchIfcSelect(ifcId: string): Promise<BimSelectedData> {
  const body: IfcSelectRequest = { ifc_id: ifcId }
  const response = await fetch(`${IFC_API_BASE}/ifc/select`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error(await parseBackendError(response))
  return (await response.json()) as BimSelectedData
}

// ─── IFC Reload ────────────────────────────────────────────────────────────

/** 重新加载 IFC 文件（从后端获取最新版本） */
export async function reloadIfcFile(): Promise<Uint8Array> {
  const res = await fetch(`${IFC_API_BASE}/ifc-file?ts=${Date.now()}`)
  if (!res.ok) throw new Error(await parseBackendError(res))
  const blob = await res.blob()
  return new Uint8Array(await blob.arrayBuffer())
}

// ─── IFC Patch ─────────────────────────────────────────────────────────────

/** 提交 IFC Patch 修改 */
export async function applyIfcPatch(payload: IfcPatchRequest): Promise<void> {
  const res = await fetch(`${IFC_API_BASE}/aligned-json/patch`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(await parseBackendError(res))
  const result = (await res.json()) as IfcPatchResponse
  if (result.code !== undefined && result.code !== 200) {
    throw new Error(result.msg || 'Patch failed')
  }
}

// ─── IFC URL (project lookup) ─────────────────────────────────────────────

/** 根据项目 ID 查找 IFC URL */
export async function fetchIfcUrlByProjectId(projectId: number): Promise<string | null> {
  try {
    const res = await fetch(`/api/projects/${projectId}`)
    if (!res.ok) return null
    const data = (await res.json()) as { ifc_url?: string }
    return data.ifc_url ?? null
  } catch {
    return null
  }
}
