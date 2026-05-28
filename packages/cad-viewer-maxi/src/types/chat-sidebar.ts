/**
 * ChatSidebar.vue 类型定义
 * 包含消息、步骤、日志及相关数据结构。
 */

// ─── Message ──────────────────────────────────────────────────────────────────

export type MessageRole = 'user' | 'ai'

/** 工程量清单卡片数据 */
export interface QtoCardData {
  /** 卡片标题 */
  title: string
  /** Excel 下载地址 */
  excelUrl: string
  /** 副标题 / 描述文本 */
  subtitle?: string
}

/** BIM 模型卡片数据 */
export interface BimCardData {
  /** 卡片标题 */
  title: string
  /** BIM 模型文件地址 */
  bimUrl: string
  /** 副标题 / 描述文本 */
  subtitle?: string
}

/** text2sql 查询结果卡片数据 */
export interface TableCardData {
  /** 报表名称 */
  reportName: string
  /** 列名列表 */
  columns: string[]
  /** 总记录数 */
  total: number
  /** 行数据列表 */
  rows: Record<string, unknown>[]
  /** 结果类型：1-报表，2-查询结果 */
  type: 1 | 2
}

/** 风险报告卡片数据 */
export interface RiskCardData {
  /** 卡片标题 */
  title: string
  /** 副标题 / 描述文本 */
  subtitle?: string
}

/** 聊天气泡消息 */
export interface ChatMessage {
  role: MessageRole
  text: string
  fileName?: string
  isProgress?: boolean
  /** 工程量清单结果卡片（role='ai' 时使用） */
  qtoCard?: QtoCardData
  /** BIM 模型结果卡片（role='ai' 时使用） */
  bimCard?: BimCardData
  /** text2sql 查询结果卡片（role='ai' 时使用） */
  tableCard?: TableCardData
  /** 风险报告卡片（role='ai' 时使用） */
  riskCard?: RiskCardData
  /** 图纸问答结果（role='ai' 且 mode='qa' 时使用） */
  qaAnswer?: QAAnswerMessage
}

// ─── Calculation Step ────────────────────────────────────────────────────────

export type StepStatus = 'pending' | 'running' | 'completed' | 'failed'

export interface CalculationStep {
  id: string
  name: string
  timeWindow: number
  estimatedDuration: number
  percentage: number
  status: StepStatus
  startTime?: number
}

export interface SubTaskLog {
  title: string
  type: 'success' | 'loading' | 'info' | 'error'
  level: 0 | 1 | 2
  timestamp: string
  /** 所属步骤 id，用于按标签匹配 */
  stepId?: string
}

// ─── Log Group (内部使用) ─────────────────────────────────────────────────────

export interface LogGroup {
  id: string
  name: string
  status: StepStatus
  logs: SubTaskLog[]
}

// ─── Chat Mode ────────────────────────────────────────────────────────────────

/** 对话模式：text2sql 查询数据报表，或图纸问答检索知识库 */
export type ChatMode = 'text2sql' | 'qa'

// ─── QA Sources ──────────────────────────────────────────────────────────────

export interface QASource {
  id: number
  text: string
  score: number
  docId?: string
  task_id?: string
}

// ─── QA SSE event types ──────────────────────────────────────────────────────

export type QASSEType = 'start' | 'progress' | 'sources' | 'answer' | 'done' | 'error'

export interface QASSEEvent {
  type: QASSEType
  text?: string
  message_id?: string
  answer?: string
  sources?: QASource[]
  error?: string
}

// ─── QA Answer message ────────────────────────────────────────────────────────

export interface QAAnswerMessage {
  /** 固定为 'qa-answer'，模板据此渲染 */
  type: 'qa-answer'
  question: string
  answer: string
  sources: QASource[]
}
