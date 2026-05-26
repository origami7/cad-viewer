/**
 * BIM Viewer 类型定义
 */

/** BIM 构件选中后的完整数据 */
export interface BimSelectedData {
  ifc_id: string
  ifc_type?: string
  source_name?: string
  json_path?: string
  data?: Record<string, unknown>
}

/** 后端返回的楼层信息 */
export interface FloorInfo {
  idx?: string
  name?: string
  elevation?: number | null
  layer_height?: number | null
  system?: string
}

/** IFC API 楼层信息响应 */
export interface FloorsInfoResponse {
  floors?: FloorInfo[]
}

/** IFC API 系统列表响应 */
export interface SystemsResponse {
  systems?: string[]
}

/** IFC API 构件映射项 */
export interface IfcMappingItem {
  ifc_id: string
  source_name?: string
  system_name?: string
  system?: string
}

/** IFC 构件选择请求体 */
export interface IfcSelectRequest {
  ifc_id: string
}

/** JSON Patch 操作 */
export type PatchOp =
  | { op: 'replace'; path: string; value: unknown }
  | { op: 'remove'; path: string }
  | { op: 'add'; path: string; value: unknown }

/** IFC 修改记录 */
export interface IfcChange {
  ifc_id: string
  field: string
  value: unknown
}

/** IFC Patch 请求体 */
export interface IfcPatchRequest {
  patch: PatchOp[]
  ifc_list: IfcChange[]
}

/** IFC Patch 响应 */
export interface IfcPatchResponse {
  code?: number
  msg?: string
}

/** 后端错误响应 */
export interface BackendError {
  detail?: string
}

/** IFC URL 查找响应 */
export interface IfcUrlResponse {
  ifc_url?: string
}

/** IFC 加载结果 */
export interface IfcLoadResult {
  sourceName: string
  bytes: number
  modelCount: number
}

/** 构件详情信息卡数据 */
export interface InfoCardData {
  type: string
  fields: Array<{ label: string; value: string }>
}

/** 构件选中状态 */
export interface SelectionState {
  data: BimSelectedData | null
  loading: boolean
  error: string
}
