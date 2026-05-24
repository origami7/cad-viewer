import { authToken } from '../store'

const BASE_URL = '/api'

function authHeaders(): Record<string, string> {
  const token = authToken.value || localStorage.getItem('auth_token')
  return token ? { mtoken: token } : {}
}

export interface DictItem {
  id: number
  regionId: number | null
  name: string
}

export interface BaseResponse<T> {
  code: number
  msg: string
  data: T | null
}

// POST /dict/list
export interface DictListParams {
  type: 'region' | 'calculation_rule' | 'inventory_base' | 'quota_base'
  regionId?: number
}

export async function getDictList(params: DictListParams): Promise<DictItem[]> {
  const response = await fetch(`${BASE_URL}/dict/list`, {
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

  const result: BaseResponse<DictItem[]> = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '获取字典列表失败')
  }

  return result.data ?? []
}

// POST /dict/get
export interface DictGetParams {
  type: 'region' | 'calculation_rule' | 'inventory_base' | 'quota_base'
  id: number
}

export async function getDictDetail(params: DictGetParams): Promise<DictItem> {
  const response = await fetch(`${BASE_URL}/dict/get`, {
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

  const result: BaseResponse<DictItem> = await response.json()
  if (result.code !== 200 || !result.data) {
    throw new Error(result.msg || '获取字典详情失败')
  }

  return result.data
}
