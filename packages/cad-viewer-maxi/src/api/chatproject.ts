import { authToken } from '../store'

const BASE_URL = '/api'

function authHeaders(): Record<string, string> {
  const token = authToken.value || localStorage.getItem('auth_token')
  return token ? { mtoken: token } : {}
}

// ─── Response types ────────────────────────────────────────────────────────────

interface ApiResponse<T> {
  code: number
  msg: string
  data: T | null
}

// ─── 创建对话 ────────────────────────────────────────────────────────────────

export interface CreateConversationResponse {
  id: string
  title: string
  createdAt: string
}

export async function createConversation(title: string): Promise<CreateConversationResponse> {
  const response = await fetch(`${BASE_URL}/conversation/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ title }),
  })

  if (!response.ok) throw new Error(`网络错误: ${response.status}`)
  const result: ApiResponse<CreateConversationResponse> = await response.json()
  if (result.code !== 200 || !result.data) throw new Error(result.msg || '创建对话失败')
  return result.data
}

// ─── 查询对话列表 ────────────────────────────────────────────────────────────

export interface ConversationRecord {
  id: string
  title: string
  starred: boolean
  createdAt: string
  updatedAt: string
}

export async function getConversationList(): Promise<ConversationRecord[]> {
  try {
    const response = await fetch(`${BASE_URL}/conversation/list`, {
      method: 'GET',
      headers: { ...authHeaders() },
    })
    if (!response.ok) throw new Error(`网络错误: ${response.status}`)
    const result: ApiResponse<ConversationRecord[]> = await response.json()
    if (result.code !== 200) throw new Error(result.msg || '获取对话列表失败')
    return result.data ?? []
  }
  catch {
    // 接口未实现时返回空列表，不影响页面渲染
    return []
  }
}

// ─── 删除对话 ────────────────────────────────────────────────────────────────

export async function deleteConversation(id: string): Promise<void> {
  const response = await fetch(`${BASE_URL}/conversation/delete`, {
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

// ─── 收藏/取消收藏对话 ───────────────────────────────────────────────────────

export async function toggleStarConversation(id: string, starred: boolean): Promise<void> {
  const response = await fetch(`${BASE_URL}/conversation/star`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ id, starred }),
  })
  if (!response.ok) throw new Error(`网络错误: ${response.status}`)
  const result: ApiResponse<null> = await response.json()
  if (result.code !== 200) throw new Error(result.msg || '操作失败')
}

// ─── 查询历史消息 ────────────────────────────────────────────────────────────

export interface MessageRecord {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
}

export async function getConversationMessages(conversationId: string): Promise<MessageRecord[]> {
  try {
    const params = new URLSearchParams({ conversationId })
    const response = await fetch(`${BASE_URL}/conversation/messages?${params}`, {
      method: 'GET',
      headers: { ...authHeaders() },
    })
    if (!response.ok) throw new Error(`网络错误: ${response.status}`)
    const result: ApiResponse<MessageRecord[]> = await response.json()
    if (result.code !== 200) throw new Error(result.msg || '获取消息历史失败')
    return result.data ?? []
  }
  catch {
    return []
  }
}

// ─── 发送消息（流式 / 非流式）────────────────────────────────────────────────

export interface SendMessageParams {
  conversationId: string
  content: string
}

export interface SendMessageResponse {
  id: string
  content: string
  createdAt: string
}

export async function sendMessage(params: SendMessageParams): Promise<SendMessageResponse> {
  const response = await fetch(`${BASE_URL}/conversation/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) throw new Error(`网络错误: ${response.status}`)
  const result: ApiResponse<SendMessageResponse> = await response.json()
  if (result.code !== 200 || !result.data) throw new Error(result.msg || '发送消息失败')
  return result.data
}

// ─── 流式发送消息 ────────────────────────────────────────────────────────────

export type StreamChunkHandler = (content: string, done: boolean) => void

export async function sendMessageStream(
  params: SendMessageParams,
  onChunk: StreamChunkHandler,
): Promise<void> {
  const response = await fetch(`${BASE_URL}/conversation/send-stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(params),
  })

  if (!response.ok) throw new Error(`网络错误: ${response.status}`)

  const reader = response.body?.getReader()
  if (!reader) throw new Error('无法读取响应流')

  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        if (buffer) onChunk(buffer, false)
        onChunk('', true)
        break
      }
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const raw = line.slice(6).trim()
          if (!raw || raw === '[DONE]') continue
          try {
            const parsed = JSON.parse(raw)
            if (parsed.content !== undefined) {
              onChunk(parsed.content, false)
            }
          }
          catch {
            onChunk(line.slice(6), false)
          }
        }
      }
    }
  }
  finally {
    reader.releaseLock()
  }
}
