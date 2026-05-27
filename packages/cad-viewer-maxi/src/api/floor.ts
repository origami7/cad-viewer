import { authToken } from '../store'

const BASE_URL = '/api'

function authHeaders(): Record<string, string> {
  const token = authToken.value || localStorage.getItem('auth_token')
  return token ? { mtoken: token } : {}
}

function uuid16(): string {
  return 'xxxxxxxxxxxx4xxxyxxxxxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

// ─── Floor List ──────────────────────────────────────────────────────────────

export interface FloorRecord {
  id: number
  projectId: number
  buildName: string
  floorName: string
  ceilingThickness: number | null
  mainBill: string | null
  otherBill: string | null
  ifcWaterJson: string | null
  ifcElectricJson: string | null
  ifcSomokeJson: string | null
  ifcWater: string | null
  ifcElectric: string | null
  ifcSomoke: string | null
}

export interface FloorListResponse {
  code: number
  msg: string
  data: {
    records: FloorRecord[]
    total: number
    size: number
    current: number
    pages: number
  } | null
}

export interface FloorListParams {
  projectId: number
  pageNum?: number
  pageSize?: number
}

/**
 * 根据项目 ID 查询楼层列表（分页）。
 * 接口: POST /floor/list
 */
export async function getFloorList(params: FloorListParams): Promise<FloorListResponse['data']> {
  const body = {
    traceId: uuid16(),
    time: Date.now(),
    pageNum: params.pageNum ?? 1,
    pageSize: params.pageSize ?? 10,
    projectId: params.projectId,
  }

  const response = await fetch(`${BASE_URL}/floor/list`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: FloorListResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '获取楼层列表失败')
  }

  return result.data
}
