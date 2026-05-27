import { authToken } from '../store'

const BASE_URL = '/api'

function authHeaders(): Record<string, string> {
  const token = authToken.value || localStorage.getItem('auth_token')
  return token ? { mtoken: token } : {}
}

// ─── Response wrapper ──────────────────────────────────────────────────────────

interface ApiResponse<T> {
  code: number
  msg: string
  data: T | null
}

// ─── 新增对话项目 ────────────────────────────────────────────────────────────

export interface ChatProjectResponse {
  projectId: number
  userId: number
  title: string
  createdTime: string
  updatedTime: string
}

export async function createConversation(title: string): Promise<ChatProjectResponse> {
  const response = await fetch(`${BASE_URL}/chatProject/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ title }),
  })

  if (!response.ok) throw new Error(`网络错误: ${response.status}`)
  const result: ApiResponse<ChatProjectResponse> = await response.json()
  if (result.code !== 200) throw new Error(result.msg || '创建对话失败')
  if (!result.data) throw new Error('创建对话失败：无返回数据')
  return result.data
}

// ─── 更新对话项目 ────────────────────────────────────────────────────────────

export interface UpdateConversationParams {
  id: number
  title?: string
}

export async function updateConversation(params: UpdateConversationParams): Promise<ChatProjectResponse> {
  const response = await fetch(`${BASE_URL}/chatProject/update`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) throw new Error(`网络错误: ${response.status}`)
  const result: ApiResponse<ChatProjectResponse> = await response.json()
  if (result.code !== 200) throw new Error(result.msg || '更新对话失败')
  if (!result.data) throw new Error('更新对话失败：无返回数据')
  return result.data
}

// ─── 删除对话项目 ────────────────────────────────────────────────────────────

export async function deleteConversation(id: number): Promise<void> {
  const response = await fetch(`${BASE_URL}/chatProject/delete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ id }),
  })

  if (!response.ok) throw new Error(`网络错误: ${response.status}`)
  const result: ApiResponse<null> = await response.json()
  if (result.code !== 200) throw new Error(result.msg || '删除对话失败')
}

// ─── 查询对话项目列表 ────────────────────────────────────────────────────────

export interface ChatProjectRecord {
  id: number
  userId: number
  title: string
  createdTime: string
  updatedTime: string
}

export interface ChatProjectListParams {
  pageNum?: number
  pageSize?: number
}

export interface ChatProjectListResponse {
  records: ChatProjectRecord[]
  total: number
  size: number
  current: number
  pages: number
}

export async function getConversationList(
  params: ChatProjectListParams = {},
): Promise<ChatProjectRecord[]> {
  try {
    const response = await fetch(`${BASE_URL}/chatProject/list`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
        body: JSON.stringify({
          pageNum: params.pageNum ?? 1,
          pageSize: params.pageSize ?? 10,
        }),
    })

    if (!response.ok) throw new Error(`网络错误: ${response.status}`)
    const result: ApiResponse<ChatProjectListResponse> = await response.json()
    if (result.code !== 200) throw new Error(result.msg || '获取对话列表失败')
    return result.data?.records ?? []
  }
  catch {
    return []
  }
}

// ─── 提交问答 ──────────────────────────────────────────────────────────────────

export interface ChatAskResponse {
  buzTaskId: string
}

export async function askQuestion(projectId: number, question: string): Promise<ChatAskResponse> {
  const response = await fetch(`${BASE_URL}/chatProject/ask`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ projectId, question }),
  })

  if (!response.ok) throw new Error(`网络错误: ${response.status}`)
  const result: ApiResponse<ChatAskResponse> = await response.json()
  if (result.code !== 200) throw new Error(result.msg || '提交问答失败')
  if (!result.data) throw new Error('提交问答失败：无返回数据')
  return result.data
}

// ─── 查询对话项目详情（含消息记录）───────────────────────────────────────────

export interface UserRecord {
  id: number
  buzTaskId: string
  taskType: number
  taskStatus: number
  content: string
  answer: string
  sources: string
  projectId: number
  createTime: string
  updateTime: string
}

export interface ChatProjectDetailResponse extends ChatProjectResponse {
  userRecords: {
    records: UserRecord[]
    total: number
    size: number
    current: number
  }
}

export interface GetConversationDetailParams {
  id: number
  pageNum?: number
  pageSize?: number
}

export async function getConversationDetail(
  params: GetConversationDetailParams,
): Promise<ChatProjectDetailResponse> {
  const response = await fetch(`${BASE_URL}/chatProject/get`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({
      id: params.id,
      pageNum: params.pageNum ?? 1,
      pageSize: params.pageSize ?? 50,
    }),
  })

  if (!response.ok) throw new Error(`网络错误: ${response.status}`)
  const result: ApiResponse<ChatProjectDetailResponse> = await response.json()
  if (result.code !== 200 || !result.data) throw new Error(result.msg || '获取对话详情失败')
  return result.data
}

// ─── 追加消息记录（流式问答结束后入库）───────────────────────────────────────

export interface AddMessageParams {
  projectId: number
  question: string
  answer: string
  buzTaskId?: string
  sources?: string
}

export interface AddMessageResponse {
  recordId: number
}

export async function addMessage(params: AddMessageParams): Promise<void> {
  const response = await fetch(`${BASE_URL}/chatProject/addMessage`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) throw new Error(`网络错误: ${response.status}`)
  const result: ApiResponse<AddMessageResponse> = await response.json()
  if (result.code !== 200) throw new Error(result.msg || '追加消息失败')
}
