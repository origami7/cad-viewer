import { authToken } from '../store'

const BASE_URL = '/api'

function authHeaders(): Record<string, string> {
  const token = authToken.value || localStorage.getItem('auth_token')
  return token ? { mtoken: token } : {}
}

// ─── Types ─────────────────────────────────────────────────────────────────────

/** 风险报告实体，与列表和详情共用 */
export interface ProjectRiskReport {
  id: number
  projectId: number
  system: string
  componentId: string
  componentName: string
  problem: string
  updateTime: string
  createTime: string
}

// ─── Risk Report List ──────────────────────────────────────────────────────────

export interface ProjectRiskReportListParams {
  projectId?: number
  system?: string
  pageNum?: number
  pageSize?: number
}

export interface ProjectRiskReportListResponse {
  code: number
  msg: string
  data: {
    records: ProjectRiskReport[]
    total: number
    size: number
    current: number
    pages: number
  } | null
}

/**
 * 分页查询风险报告列表。
 * 接口: POST /projectRiskReport/list
 */
export async function getRiskReportList(
  params: ProjectRiskReportListParams,
): Promise<ProjectRiskReportListResponse['data']> {
  const response = await fetch(`${BASE_URL}/projectRiskReport/list`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: ProjectRiskReportListResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '获取风险报告列表失败')
  }

  return result.data
}

export interface ProjectRiskReportGetParams {
  id: number
}

export interface ProjectRiskReportGetResponse {
  code: number
  msg: string
  data: ProjectRiskReport | null
}

/**
 * 根据 ID 查询单条风险报告详情。
 * 接口: POST /projectRiskReport/get
 */
export async function getRiskReportDetail(id: number): Promise<ProjectRiskReport> {
  const response = await fetch(`${BASE_URL}/projectRiskReport/get`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ id }),
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: ProjectRiskReportGetResponse = await response.json()
  if (result.code !== 200 || !result.data) {
    throw new Error(result.msg || '获取风险报告详情失败')
  }

  return result.data
}

// ─── Component Update (Batch-style single update) ─────────────────────────────

export interface ComponentBatchUpdateParams {
  projectId: number
  componentName: string
  newComponentName?: string
  specification?: string
  model?: string
  material?: string
  installationHeight?: string
}

export interface ComponentBatchUpdateResponse {
  code: number
  msg: string
  data: boolean
}

/**
 * 根据项目 ID 和原构件名称精确匹配 component 表中的构件，对指定字段执行部分更新。
 * 接口: POST /component/updateBatch
 */
export async function updateComponent(params: ComponentBatchUpdateParams): Promise<boolean> {
  const response = await fetch(`${BASE_URL}/component/updateBatch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: ComponentBatchUpdateResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '修改失败')
  }

  return result.data
}

// ─── Component Center / 构件中心坐标 ─────────────────────────────────────────

export interface ComponentCenterDto {
  /** 所属 canvas 的 id */
  canvasId: string
  /** 构件名称 */
  componentName: string
  /** 中心坐标字符串，如 "(x, y)" 或 "(x1,y1),(x2,y2)" */
  center: string
  /** 边界框字符串，如 "(x1,y1,x2,y2)" */
  bbox: string
  /** 分类：1=平面图，2=系统图，3=设计说明，4=其他 */
  category: 1 | 2 | 3 | 4
  /** 图例名称 */
  legend: string
}

export interface GetComponentCenterResponse {
  code: number
  msg: string
  data: ComponentCenterDto[] | null
}

/**
 * 根据项目 ID 和构件名称查询构件在图纸中的中心坐标。
 * 接口: POST /project/getComponentcenter
 */
export async function getComponentCenter(
  projectId: number,
  componentName: string,
): Promise<ComponentCenterDto[]> {
  const response = await fetch(`${BASE_URL}/project/getComponentcenter`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ projectId, componentName }),
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: GetComponentCenterResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '获取构件坐标失败')
  }

  return result.data ?? []
}
