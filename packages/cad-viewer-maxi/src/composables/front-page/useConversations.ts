import { ref } from 'vue'
import {
  createConversation,
  deleteConversation,
  getConversationList,
  getConversationDetail,
  type ChatProjectRecord,
} from '@/api/chatproject'
import type { Message } from '@/types/conversation'

function toMessages(records: { id: number; buzTaskId: string; taskType: number; taskStatus: number; content: string; answer: string; createTime: string; updateTime: string }[]): Message[] {
  const messages: Message[] = []
  for (const record of records) {
    messages.push({
      id: String(record.id),
      role: 'user',
      content: record.content,
      createdAt: new Date(record.createTime),
    })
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

const MAX_POLL_ROUNDS = 20
const POLL_INTERVAL_MS = 1500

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
      const records = await getConversationList({ pageSize: 5 })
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
   * 发送用户消息（创建/追加对话后，等待 AI 回复）
   * - 若无 activeConversationId：创建新对话 → 轮询 getConversationDetail 直到有 UserRecord
   * - 若有 activeConversationId：追加消息后轮询直到出现新消息
   */
  async function sendMessage(content: string): Promise<void> {
    sending.value = true

    try {
      if (!activeConversationId.value) {
        // 新建对话（后端创建 ChatProject + UserRecord，异步生成 AI 回复）
        const record = await createConversation(content)
        const convId = record.projectId
        activeConversationId.value = convId
        activeMessages.value = []

        // 标题用内容前20字
        const conv = conversations.value.find((c) => c.id === convId)
        if (conv) conv.title = content.slice(0, 20)

        // 轮询等待后端 AI 回复出现
        await pollForMessages(convId, 0)
      }
      else {
        // 继续对话：追加消息后轮询
        await pollForMessages(activeConversationId.value, activeMessages.value.length)
      }
    }
    finally {
      sending.value = false
    }
  }

  /**
   * 轮询 getConversationDetail，直到 records 数量超过 minExpected
   */
  async function pollForMessages(convId: number, minExpected: number): Promise<void> {
    for (let i = 0; i < MAX_POLL_ROUNDS; i++) {
      await delay(POLL_INTERVAL_MS)
      try {
        const detail = await getConversationDetail({ id: convId, pageSize: 50 })
        const msgs = toMessages(detail.userRecords.records)
        if (msgs.length > minExpected) {
          activeMessages.value = msgs
          // 更新侧边栏对话标题
          const conv = conversations.value.find((c) => c.id === convId)
          if (conv && conv.title === '新对话') {
            conv.title = msgs[0]?.content.slice(0, 20) ?? conv.title
          }
          return
        }
      }
      catch {
        // 轮询出错继续等待
      }
    }
    // 轮询耗尽，追加一条提示
    activeMessages.value.push({
      id: `err-${Date.now()}`,
      role: 'assistant',
      content: 'AI 回复生成中，请稍后刷新对话查看。',
      createdAt: new Date(),
    })
  }

  async function loadMessages(conversationId: number) {
    activeConversationId.value = conversationId
    activeMessages.value = []
    try {
      const detail = await getConversationDetail({ id: conversationId, pageSize: 50 })
      activeMessages.value = toMessages(detail.userRecords.records)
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

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
