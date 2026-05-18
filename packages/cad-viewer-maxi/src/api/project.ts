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

// ─── Project Create ─────────────────────────────────────────────────────────

export interface ProjectCreateRequest {
  traceId: string
  time: number
  pageNum: number
  pageSize: number
  projectName: string
  dwgUrl: string
}

export interface ProjectCreateResponse {
  code: number
  msg: string
  data: {
    projectId: string
  } | null
}

export async function createProject(
  projectName: string,
  dwgUrl: string,
): Promise<string> {
  const body: ProjectCreateRequest = {
    traceId: uuid16(),
    time: Date.now(),
    pageNum: 0,
    pageSize: 0,
    projectName,
    dwgUrl,
  }

  const response = await fetch(`${BASE_URL}/project/create`, {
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

  const result: ProjectCreateResponse = await response.json()
  if (result.code !== 200 || !result.data) {
    throw new Error(result.msg || '创建项目失败')
  }

  return result.data.projectId
}
