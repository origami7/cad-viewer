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

// ─── Project List ────────────────────────────────────────────────────────────

export interface ProjectRecord {
  id: number
  buzTaskId: string
  agentTaskId: number
  userId: number
  projectName: string
  originPicIds: string
  floorAboveNum: string
  mainBill: string
  otherBill: string
  dwg2dxfUrl: string
  ifcUrl: string
  bimUrl: string
}

export interface ProjectListResponse {
  code: number
  msg: string
  data: {
    records: ProjectRecord[]
    total: number
    size: number
    current: number
    pages: number
  } | null
}

export interface ProjectListParams {
  pageNum: number
  pageSize: number
  userId?: number
}

export async function getProjectList(
  params: ProjectListParams,
): Promise<ProjectListResponse['data']> {
  const response = await fetch(`${BASE_URL}/project/list`, {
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

  const result: ProjectListResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '获取项目列表失败')
  }

  return result.data
}

// ─── Project Details & Workflow Polling ──────────────────────────────────────

export interface ProjectDetail {
  id: number
  taskId: number
  userId: number
  projectName: string
  originPicIds: string
  floorAboveNum: string
  mainBill: string
  otherBill: string
  dwg2dxfUrl: string
  ifcUrl: string
  bimUrl: string
  details: ProjectWorkflowDetail[]
}

export interface ProjectWorkflowDetail {
  id: number
  processId: number
  /** node identifier: 'drawing-pre' | 'drawing-split' | 'component-identify' | 'inference-property' | 'other-component-complete' */
  node: string
  /** status: '0'=WAIT, '1'=COMPLETE, '2'=RUNNING, '3'=FAIL (backend sends as string) */
  status: string
  other: string | null
  createTime: string
}

export interface ProjectDetailsResponse {
  code: number
  msg: string
  data: ProjectDetail | null
}

export interface ProjectDetailsParams {
  id: number
}

export async function getProjectDetails(id: number): Promise<ProjectDetail> {
  const body: ProjectDetailsParams = { id }

  const response = await fetch(`${BASE_URL}/project/get`, {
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

  const result: ProjectDetailsResponse = await response.json()
  if (result.code !== 200 || !result.data) {
    throw new Error(result.msg || '获取项目详情失败')
  }

  return result.data
}

// ─── Project Delete ──────────────────────────────────────────────────────────

export interface ProjectDeleteParams {
  id: number
}

export interface ProjectDeleteResponse {
  code: number
  msg: string
  data: null
}

export async function deleteProject(id: number): Promise<void> {
  const body: ProjectDeleteParams = { id }

  const response = await fetch(`${BASE_URL}/project/delete`, {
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

  const result: ProjectDeleteResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '删除项目失败')
  }
}
