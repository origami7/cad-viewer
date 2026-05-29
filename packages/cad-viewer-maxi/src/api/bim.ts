import { authToken } from '../store'

const BASE_URL = '/api'

function authHeaders(): Record<string, string> {
  const token = authToken.value || localStorage.getItem('auth_token')
  return token ? { mtoken: token } : {}
}

export interface BimProjectInfo {
  id: number
  projectName: string
  bimStatus: number // 0=未生成, 1=成功, 2=生成中
  bimJobId: string | null
  bimUrl: string | null
  bimReportUrl: string | null
}

export interface BimCreateResponse {
  code: number
  msg: string
  data: BimProjectInfo | null
}

export interface BimQueryResponse {
  code: number
  msg: string
  data: BimProjectInfo | null
}

/**
 * 触发 BIM 模型生成任务
 * GET /bim/create?projectId=xxx
 */
export async function bimCreate(projectId: number): Promise<BimCreateResponse> {
  const response = await fetch(
    `${BASE_URL}/bim/create?projectId=${projectId}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
    },
  )

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  return response.json() as Promise<BimCreateResponse>
}

/**
 * 查询 BIM 生成状态
 * GET /bim/xxx?projectId=xxx   (复用同一端点，仅 GET 查询)
 */
export async function bimQuery(projectId: number): Promise<BimQueryResponse> {
  const response = await fetch(
    `${BASE_URL}/bim/create?projectId=${projectId}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
    },
  )

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  return response.json() as Promise<BimQueryResponse>
}
