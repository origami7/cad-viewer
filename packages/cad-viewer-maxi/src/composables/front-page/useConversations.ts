import { ref } from 'vue'
import {
  getConversationList,
  createConversation,
  deleteConversation,
  toggleStarConversation,
  getConversationMessages,
  sendMessageStream,
  type MessageRecord,
} from '@/api/chatproject'
import type { Message } from '@/types/conversation'

function toMessage(record: MessageRecord): Message {
  return {
    id: record.id,
    role: record.role,
    content: record.content,
    createdAt: new Date(record.createdAt),
  }
}

export function useConversations() {
  const conversations = ref<{
    id: string
    title: string
    starred: boolean
    createdAt: Date
    updatedAt: Date
  }[]>([])
  const loadingList = ref(false)
  const activeConversationId = ref<string | null>(null)
  const activeMessages = ref<Message[]>([])

  async function loadList() {
    loadingList.value = true
    try {
      const records = await getConversationList()
      conversations.value = records.map((r) => ({
        id: r.id,
        title: r.title,
        starred: r.starred,
        createdAt: new Date(r.createdAt),
        updatedAt: new Date(r.updatedAt),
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
      id: record.id,
      title: record.title,
      starred: false,
      createdAt: new Date(record.createdAt),
      updatedAt: new Date(),
    }
    conversations.value.unshift(conv)
    return conv
  }

  async function loadMessages(conversationId: string) {
    activeConversationId.value = conversationId
    activeMessages.value = []
    try {
      const records = await getConversationMessages(conversationId)
      activeMessages.value = records.map(toMessage)
    }
    catch {
      activeMessages.value = []
    }
  }

  async function sendUserMessage(conversationId: string, content: string) {
    const userMsg: Message = {
      id: `tmp-${Date.now()}`,
      role: 'user',
      content,
      createdAt: new Date(),
    }
    activeMessages.value.push(userMsg)

    const aiMsg: Message = {
      id: `loading-${Date.now()}`,
      role: 'assistant',
      content: '',
      createdAt: new Date(),
    }
    activeMessages.value.push(aiMsg)

    const conv = conversations.value.find((c) => c.id === conversationId)
    if (conv && conv.title === '新对话') {
      conv.title = content.slice(0, 20)
    }

    try {
      await sendMessageStream(
        { conversationId, content },
        (chunk, done) => {
          const lastMsg = activeMessages.value[activeMessages.value.length - 1]
          if (done) {
            lastMsg.id = `ai-${Date.now()}`
          }
          else {
            lastMsg.content += chunk
          }
        },
      )
    }
    catch (err) {
      const lastMsg = activeMessages.value[activeMessages.value.length - 1]
      lastMsg.content = err instanceof Error ? err.message : '请求失败，请重试'
    }
  }

  async function removeConversation(id: string) {
    await deleteConversation(id)
    conversations.value = conversations.value.filter((c) => c.id !== id)
    if (activeConversationId.value === id) {
      activeConversationId.value = null
      activeMessages.value = []
    }
  }

  async function toggleStar(id: string) {
    const conv = conversations.value.find((c) => c.id === id)
    if (!conv) return
    const newStarred = !conv.starred
    await toggleStarConversation(id, newStarred)
    conv.starred = newStarred
  }

  return {
    conversations,
    loadingList,
    activeConversationId,
    activeMessages,
    loadList,
    startNewConversation,
    loadMessages,
    sendUserMessage,
    removeConversation,
    toggleStar,
  }
}
