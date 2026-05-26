import { ref } from 'vue'
import {
  askQuestion,
  createConversation,
  deleteConversation,
  getConversationDetail,
  getConversationList,
  type ChatProjectRecord,
  type UserRecord,
} from '@/api/chatproject'
import type { Message } from '@/types/conversation'

const MAX_POLL_ROUNDS = 60
const POLL_INTERVAL_MS = 3000

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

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
   * 发送用户消息（create → ask → get 轮询三步走）
   *
   * - 无 activeConversationId：新建对话项目 → 提交问题 → 轮询等待 AI 回复
   * - 有 activeConversationId：直接追加问题 → 轮询等待 AI 回复
   */
  async function sendMessage(question: string): Promise<void> {
    sending.value = true
    let pendingId: string | null = null

    try {
      if (!activeConversationId.value) {
        // 步骤 1：create — 创建对话项目（仅创建项目，不触发任务）
        const conv = await createConversation(question.slice(0, 20))
        activeConversationId.value = conv.projectId
        activeMessages.value = []

        // 步骤 2：ask — 提交问题，后端写入 UserRecord，返回 buzTaskId
        const { buzTaskId } = await askQuestion(conv.projectId, question)

        // 步骤 3：get — 轮询，直到 buzTaskId 对应的记录出现且 answer 有值
        pendingId = `pending-${buzTaskId}`
        activeMessages.value.push({
          id: pendingId,
          role: 'user',
          content: question,
          createdAt: new Date(),
        })
        await pollForAnswer(conv.projectId, buzTaskId)
      }
      else {
        const { buzTaskId } = await askQuestion(activeConversationId.value, question)
        pendingId = `pending-${buzTaskId}`
        activeMessages.value.push({
          id: pendingId,
          role: 'user',
          content: question,
          createdAt: new Date(),
        })
        await pollForAnswer(activeConversationId.value, buzTaskId)
      }
    }
    catch (err) {
      // ask 或轮询出错，移除 pending 消息避免残留
      if (pendingId) {
        activeMessages.value = activeMessages.value.filter((m) => m.id !== pendingId)
      }
      sending.value = false
      throw err
    }
  }

  /**
   * 轮询 getConversationDetail，直到找到指定 buzTaskId 的记录且 answer 有值
   */
  async function pollForAnswer(convId: number, buzTaskId: string): Promise<void> {
    for (let i = 0; i < MAX_POLL_ROUNDS; i++) {
      await delay(POLL_INTERVAL_MS)

      let detail
      try {
        detail = await getConversationDetail({ id: convId, pageSize: 50 })
      }
      catch {
        continue
      }

      const record = detail.userRecords.records.find((r) => r.buzTaskId === buzTaskId)

      if (record?.answer) {
        // AI 回复到达，替换 pending-user 消息
        activeMessages.value = parseRecordsToMessages(detail.userRecords.records)
        return
      }

      // 仍无 answer 但有新记录（可能是其他轮询），同步消息状态防止 UI 空白
      if (detail.userRecords.records.length > 0) {
        const msgs = parseRecordsToMessages(detail.userRecords.records)
        if (msgs.length > activeMessages.value.length) {
          activeMessages.value = msgs
        }
      }
    }

    // 轮询耗尽，追加超时提示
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
