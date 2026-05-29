import { reactive, ref } from 'vue'
import { fetchEventSource } from '@microsoft/fetch-event-source'
import {
  addMessage,
  createConversation,
  deleteConversation,
  getConversationDetail,
  getConversationList,
  type ChatProjectRecord,
  type UserRecord,
} from '@/api/chatproject'
import { authToken, user } from '@/store'
import type { Message } from '@/types/conversation'

function parseRecordToMessage(record: UserRecord): Message {
  return {
    id: String(record.id),
    role: 'user',
    content: record.content,
    createdAt: new Date(record.createTime),
  }
}

function parseRecordsToMessages(records: UserRecord[]): Message[] {
  const messages: Message[] = []
  for (const record of records) {
    messages.push(parseRecordToMessage(record))
    if (record.answer) {
      messages.push({
        id: `ai-${record.id}`,
        role: 'assistant',
        content: record.answer,
        createdAt: new Date(record.updateTime),
      })
    }
  }
  return messages
}

export function useConversations() {
  const conversations = ref<{
    id: number
    title: string
    createdAt: Date
    updatedAt: Date
  }[]>([])
  const loadingList = ref(false)
  const activeConversationId = ref<number | null>(null)
  const activeMessages = ref<Message[]>([])
  const sending = ref(false)

  async function loadList() {
    loadingList.value = true
    try {
      const records = await getConversationList({ pageSize: 50 })
      conversations.value = records.map((r: ChatProjectRecord) => ({
        id: r.id,
        title: r.title,
        createdAt: new Date(r.createdTime),
        updatedAt: new Date(r.updatedTime),
      }))
    }
    catch {
      conversations.value = []
    }
    finally {
      loadingList.value = false
    }
  }

  /**
   * 发送用户消息，建立 SSE 流式连接实时接收 AI 回复
   *
   * - 无 activeConversationId：新建对话项目 → 提交问题 → SSE 流式接收
   * - 有 activeConversationId：直接追加问题 → SSE 流式接收
   */
  async function sendMessage(question: string): Promise<void> {
    sending.value = true
    let userMsgId: string | null = null
    let aiMsgId: string | null = null
    let convId: number | null = null

    // 立即追加用户消息和空占位 AI 消息
    if (!activeConversationId.value) {
      // create — 创建对话项目
      const conv = await createConversation(question.slice(0, 20))
      activeConversationId.value = conv.projectId
      convId = conv.projectId
      activeMessages.value = []
    }
    else {
      convId = activeConversationId.value
    }

    userMsgId = `user-${Date.now()}`
    aiMsgId = `ai-streaming-${Date.now()}`
    activeMessages.value.push({
      id: userMsgId,
      role: 'user',
      content: question,
      createdAt: new Date(),
    })

    const aiMessage = reactive<Message>({
      id: aiMsgId,
      role: 'assistant',
      content: '',
      createdAt: new Date(),
      sources: undefined,
    })
    activeMessages.value.push(aiMessage)

    // 建立 SSE 流式连接
    try {
      await streamAnswer(convId!, aiMessage, question)
      // 流结束，追加消息记录到数据库
      await addMessage({
        chatProjectId: convId!,
        question,
        answer: aiMessage.content,
      })
    }
    catch (err) {
      // 流式出错，清理占位消息避免残留
      if (aiMsgId) {
        activeMessages.value = activeMessages.value.filter((m) => m.id !== aiMsgId)
      }
      sending.value = false
      throw err
    }

    sending.value = false
  }

  /**
   * 通过 SSE 流式接收 AI 回复
   * 后端格式：event: message\ndata: {"type": "answer", "text": "...", ...}\n\n
   */
  function streamAnswer(convId: number, aiMessage: Message, question: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const ctrl = new AbortController()

      const token = authToken.value || localStorage.getItem('auth_token')
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      if (token) headers.mtoken = token

      fetchEventSource('/qastreamapi/qa_ask', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          user_question: question,
          project_id: convId,
          user_id: String(user.id),
          top_k: 5,
        }),
        signal: ctrl.signal,

        async onmessage(ev) {
          if (!ev.data) return
          try {
            const data = JSON.parse(ev.data)
            if (data.type === 'answer') {
              // 追加到占位消息，Vue 响应式自动触发视图更新（打字机效果）
              aiMessage.content += data.text ?? ''
            }
            else if (data.type === 'done') {
              // 完整回答接收完毕，将来源文档信息附加到消息上
              if (data.sources) {
                aiMessage.sources = data.sources
              }
            }
          }
          catch {
            // ignore parse errors
          }
        },

        onerror(err) {
          reject(err)
          ctrl.abort()
        },

        onclose() {
          resolve()
        },
      })
    })
  }

  async function loadMessages(conversationId: number) {
    activeConversationId.value = conversationId
    activeMessages.value = []
    try {
      const detail = await getConversationDetail({ id: conversationId, pageSize: 50 })
      activeMessages.value = parseRecordsToMessages(detail.userRecords.records)
    }
    catch {
      activeMessages.value = []
    }
  }

  async function removeConversation(id: number) {
    await deleteConversation(id)
    conversations.value = conversations.value.filter((c) => c.id !== id)
    if (activeConversationId.value === id) {
      activeConversationId.value = null
      activeMessages.value = []
    }
  }

  return {
    conversations,
    loadingList,
    sending,
    activeConversationId,
    activeMessages,
    loadList,
    sendMessage,
    loadMessages,
    removeConversation,
  }
}
