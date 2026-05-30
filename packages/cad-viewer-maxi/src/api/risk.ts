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

// ─── Risk Report Update ────────────────────────────────────────────────────────

export interface ProjectRiskReportUpdateParams {
  id: number
  componentName?: string
  specification?: string
  modelType?: string
  material?: string
  installHeight?: string
  systemType?: string
  connectionType?: string
  installMethod?: string
}

export interface ProjectRiskReportUpdateResponse {
  code: number
  msg: string
  data: boolean
}

/**
 * 更新风险报告中的构件信息（规格、型号、安装高度、系统类型）。
 * 接口: POST /projectRiskReport/update
 */
export async function updateRiskReport(params: ProjectRiskReportUpdateParams): Promise<boolean> {
  const response = await fetch(`${BASE_URL}/projectRiskReport/update`, {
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

  const result: ProjectRiskReportUpdateResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '修改失败')
  }

  return result.data
}
