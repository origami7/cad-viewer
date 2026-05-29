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

/** BIM 模型卡片数据 */
export interface BimCardData {
  /** 卡片标题（项目名称） */
  title: string
  /** 副标题 / 描述文本 */
  subtitle?: string
  /** BIM 模型 URL */
  bimUrl: string | null
  /** BIM 报告 URL */
  bimReportUrl: string | null
}

/** 聊天气泡消息 */
export interface ChatMessage {
  role: MessageRole
  text: string
  fileName?: string
  /** 计量进度流式视图（QTO 步骤进度） */
  isProgress?: boolean
  /** 流式文本（图纸问答 / 其他 SSE 场景） */
  isStreaming?: boolean
  /** 工程量清单结果卡片（role='ai' 时使用） */
  qtoCard?: QtoCardData
  /** text2sql 查询结果卡片（role='ai' 时使用） */
  tableCard?: TableCardData
  /** 风险报告卡片（role='ai' 时使用） */
  riskCard?: RiskCardData
  /** BIM 模型卡片（role='ai' 时使用） */
  bimCard?: BimCardData
}

// ─── Calculation Step ────────────────────────────────────────────────────────

export type StepStatus = 'pending' | 'running' | 'completed' | 'failed'

export interface CalculationStep {
  /** 前端步骤 ID：1-预处理，2-主体构件识别，3-属性规格推理，4-其他构件生成 */
  id: number
  name: string
  timeWindow: number
  estimatedDuration: number
  percentage: number
  status: StepStatus
  startTime?: number
  /**
   * 该前端步骤对应的后端节点列表。
   * 前端状态由这些后端节点的综合状态推导得出（优先级：failed > running > completed > pending）。
   * 例如：步骤1(预处理)由 drawing-pre、drawing-split、anchor_detection_node 三个后端节点共同决定。
   */
  backendNodes?: string[]
  /**
   * 该步骤对应的后端原始状态码。
   * 由 useCalculationTask 在批量处理 details 时写入，格式为 '0'|'1'|'2'|'3'。
   */
  backendNodeStatus?: string
}

export interface SubTaskLog {
  title: string
  type: 'success' | 'loading' | 'info' | 'error'
  level: 0 | 1 | 2
  timestamp: string
  /** 所属步骤 id（对应 CalculationStep.id），用于按标签匹配 */
  stepId?: number
}

// ─── Sub-Step ─────────────────────────────────────────────────────────────────

export type SubStepStatus = 'pending' | 'running' | 'completed' | 'failed'

export interface SubStep {
  id: string
  name: string
  status: SubStepStatus
}

// ─── Log Group (内部使用) ─────────────────────────────────────────────────────

export interface LogGroup {
  id: number
  name: string
  status: StepStatus
  logs: SubTaskLog[]
  /** 子进程列表 */
  subSteps: SubStep[]
}

// ─── Chat Mode ────────────────────────────────────────────────────────────────

/** 对话模式：text2sql 查询数据报表，或图纸问答检索知识库 */
export type ChatMode = 'text2sql' | 'qa'

// ─── QA Sources (入库用) ────────────────────────────────────────────────────

export interface QASource {
  id: number
  text: string
  score: number
  docId?: string
  task_id?: string
}

// ─── Bill Tree Node ────────────────────────────────────────────────────────────

/** 工程量清单树节点（用于 ChecklistSidebar 和算量流程） */
export interface BillNode {
  id: string
  name: string
  quantity?: number
  unit?: string
  /** 层级深度，从 0 开始 */
  level: number
  isLeaf: boolean
  /** 扁平列表中的索引，用于搜索定位 */
  flatIndex?: number
  /** 关联的图元信息 */
  elementId?: string
  coordinates?: { x: number; y: number }
  /** 构件条数 */
  count?: number
  /** 额外属性 */
  properties?: Record<string, string | number | boolean>
  children?: BillNode[]
}

/** 属性面板条目 */
export interface PropertyItem {
  key: string
  value: string | number | boolean
  highlight?: boolean
}
