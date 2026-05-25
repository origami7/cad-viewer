import { ref } from 'vue'
import {
  createConversation,
  deleteConversation,
  getConversationList,
  getConversationDetail,
  type ChatProjectRecord,
  type UserRecord,
} from '@/api/chatproject'
import type { Message } from '@/types/conversation'

function toMessages(records: UserRecord[]): Message[] {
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

  async function loadList() {
    loadingList.value = true
    try {
      const records = await getConversationList({ pageSize: 100 })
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

  async function startNewConversation(title: string) {
    const record = await createConversation(title)
    const conv = {
      id: record.projectId,
      title: record.title,
      createdAt: new Date(record.createdTime),
      updatedAt: new Date(record.updatedTime),
    }
    conversations.value.unshift(conv)
    activeConversationId.value = conv.id
    activeMessages.value = []
    return conv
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
    activeConversationId,
    activeMessages,
    loadList,
    startNewConversation,
    loadMessages,
    removeConversation,
  }
}
