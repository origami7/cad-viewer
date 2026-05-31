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
  /** 计量状态: 0=进行中, 1=成功, 2=失败 */
  qtoStatus?: QtoStatus
  mainBillExcelUrl?: string | null
  componentUrl?: string | null
}

export interface ProjectWorkflowDetail {
  id: number
  processId: number
  /** node identifier: 'drawing-pre' | 'drawing-split' | 'circuit_detection_node' | 'inference-property' | 'other-component-complete' */
  node: string
  /** status: '0'=WAIT, '1'=COMPLETE, '2'=RUNNING, '3'=FAIL (backend sends as string) */
  status: string
  /** 节点执行信息/错误描述 */
  info: string | null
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

// ─── Component List / 构件清单 ─────────────────────────────────────────────────

export interface ComponentSummary {
  componentName: string
  componentType: string
  specification?: string
  material?: string
  unit?: string
  totalAmount: number
  count: number
}

export interface FloorSystemDto {
  floorName: string
  /** Key: 分类名称 (如 "结构", "装修"), Value: 该分类下的构件列表 */
  summaryList: Record<string, ComponentSummary[]> | null
}

export interface BuildingDto {
  buildName: string
  floorDtos: FloorSystemDto[]
}

export interface ProjectComponentResponse {
  name: string | null
  status: number
  buildings: BuildingDto[]
}

export interface GetComponentResponse {
  code: number
  msg: string
  data: ProjectComponentResponse | null
}

/**
 * 根据项目 ID 查询构件清单。
 * 接口: GET /project/getComponent?projectId=<id>
 */
export async function getComponent(projectId: number): Promise<ProjectComponentResponse> {
  const params = new URLSearchParams({ projectId: String(projectId) })

  const response = await fetch(`${BASE_URL}/project/getComponent?${params}`, {
    method: 'GET',
    headers: {
      ...authHeaders(),
    },
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: GetComponentResponse = await response.json()
  if (result.code !== 200 || !result.data) {
    throw new Error(result.msg || '获取构件清单失败')
  }

  return result.data
}

// ─── Component Detail / 构件明细分组 ─────────────────────────────────────────

export interface ComponentDetailDto {
  id: string
  canvasId: string
  componentName: string
  componentType: string
  /** 分类：1=平面图，2=系统图[图列]，3=设计说明，4=其他 */
  category: 1 | 2 | 3 | 4
  specification: string
  model: string
  material: string
  unit: string
  amount: number
  installationHeight: string
  installationLocation: string
  legend: string
  componentCode: string
  center: string
  bbox: string
  buildName: string
  floorName: string
}

export interface ComponentDetailGroupResponse {
  buildName: string
  componentName: string
  componentType: string
  specification: string
  material: string
  unit: string
  totalAmount: number
  /** 图例 PNG 地址，根据 legend 从 component_sample 表查询，未查到时为 null */
  pngUrl: string | null
  details?: ComponentDetailDto[]
}

export interface ComponentDetailRequest {
  projectId: number
  /** 楼层名称，必选，精确匹配 */
  floorName: string
  /** 楼栋名称，可选，精确匹配，如：`1#厂房` */
  buildName?: string
  componentName?: string
  componentType?: string
  specification?: string
  material?: string
}

export interface GetComponentDetailResponse {
  code: number
  msg: string
  data: ComponentDetailGroupResponse[] | null
}

/**
 * 根据项目 ID 和楼层名称查询构件明细，按构件名称 + 类型 + 规格 + 材质分组。
 * 接口: POST /project/getComponentDetail
 */
export async function getComponentDetail(
  params: ComponentDetailRequest,
): Promise<ComponentDetailGroupResponse[]> {
  const response = await fetch(`${BASE_URL}/project/getComponentDetail`, {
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

  const result: GetComponentDetailResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '获取构件明细失败')
  }

  return result.data ?? []
}

// ─── Project QTO (工程量清单) ────────────────────────────────────────────────

/** QTO 计量状态 */
export type QtoStatus = 0 | 1 | 2

export const QtoStatusLabel: Record<QtoStatus, string> = {
  0: '进行中',
  1: '成功',
  2: '失败',
}

export interface ProjectQtoCreateResponse {
  code: number
  msg: string
  data: null
}

/**
 * 触发生成工程量清单任务。
 * 接口: GET /project/qto/create?projectId=<id>
 * 触发后需轮询 /project/qto/query 查询状态。
 */
export async function qtoCreate(projectId: number): Promise<void> {
  const params = new URLSearchParams({ projectId: String(projectId) })

  const response = await fetch(`${BASE_URL}/project/qto/create?${params}`, {
    method: 'GET',
    headers: {
      ...authHeaders(),
    },
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: ProjectQtoCreateResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '触发生成清单失败')
  }
}

export interface ProjectQtoDetail {
  id: number
  buzTaskId: string
  agentTaskId: number
  userId: number
  projectName: string
  originPicIds: string
  floorAboveNum: string
  mainBill: string | null
  otherBill: string | null
  dwg2dxfUrl: string
  ifcUrl: string | null
  bimUrl: string | null
  /** 计量状态: 0=进行中, 1=成功, 2=失败 */
  qtoStatus: QtoStatus
  mainBillExcelUrl: string | null
  componentUrl: string | null
}

export interface ProjectQtoQueryResponse {
  code: number
  msg: string
  data: ProjectQtoDetail | null
}

/**
 * 查询工程量清单生成状态。
 * 接口: GET /project/qto/query?projectId=<id>
 * 建议轮询间隔 3~5 秒，qtoStatus 变为 1 或 2 时停止。
 */
export async function qtoQuery(projectId: number): Promise<ProjectQtoDetail> {
  const params = new URLSearchParams({ projectId: String(projectId) })

  const response = await fetch(`${BASE_URL}/project/qto/query?${params}`, {
    method: 'GET',
    headers: {
      ...authHeaders(),
    },
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: ProjectQtoQueryResponse = await response.json()
  if (result.code !== 200 || !result.data) {
    throw new Error(result.msg || '查询清单状态失败')
  }

  return result.data
}

// ─── Canvas / 图纸列表 ─────────────────────────────────────────────────────────

/** 图框范围: [x1, y1, x2, y2] 左下角 → 右上角坐标 */
export type PicFrame = [number, number, number, number]

/** 定位点 */
export interface AnchorPointObject {
  axis_key: string
  x: number
  y: number
}

/** 支持字符串 JSON 或对象 */
export type AnchorPoint = AnchorPointObject | string

export interface CanvasDto {
  id: string
  projectId: number
  /** 1=水系统, 2=电系统, 3=烟系统 */
  subProjectName: 1 | 2 | 3
  name: string
  /** 1=平面图, 2=系统图, 3=设计说明 */
  category: 1 | 2 | 3
  subCategory: string
  buildingName: string
  floorName: string
  dxfUrl: string
  /** [x1, y1, x2, y2] 图框范围: 左下角到右上角 */
  picFrame: PicFrame
  anchorPoint: AnchorPoint
}

/** `getCanvas` 接口响应体 data 字段 */
export interface ProjectCanvasResponse {
  dwg2dxfUrl: string
  list: CanvasDto[]
}

export interface GetCanvasResponse {
  code: number
  msg: string
  data: ProjectCanvasResponse | null
}

/**
 * 根据项目 ID 获取图纸列表。
 * 接口: GET /project/getCanvas?projectId=<id>
 */
export async function getCanvas(projectId: number): Promise<ProjectCanvasResponse> {
  const params = new URLSearchParams({ projectId: String(projectId) })

  const response = await fetch(`${BASE_URL}/project/getCanvas?${params}`, {
    method: 'GET',
    headers: {
      ...authHeaders(),
    },
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: GetCanvasResponse = await response.json()
  if (result.code !== 200 || !result.data) {
    throw new Error(result.msg || '获取图纸列表失败')
  }

  return result.data
}

// ─── Text2SQL / getResult ────────────────────────────────────────────────────

export interface GetResultRequest {
  projectId: number
  query: string
}

export interface GetResultRecord {
  reportName: string
  columns: string[]
  total: number
  rows: Record<string, unknown>[]
}

export interface GetResultResponse {
  code: number
  msg: string
  data: {
    records: GetResultRecord[]
    type: 0 | 1 | 2 | 200
  } | null
}

/**
 * Call /text/getResult (text2sql) to query project data.
 */
export async function getResultApi(req: GetResultRequest): Promise<GetResultResponse> {
  const response = await fetch(`${BASE_URL}/text/getResult`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(req),
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: GetResultResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '查询失败')
  }

  return result
}

// ─── Drawing QA ─────────────────────────────────────────────────────────────

const QA_BASE_URL = 'http://58.211.165.130:18888/qasearchapi'

export interface CanvasAskRequest {
  user_question: string
  project_id: number
  user_id: string
  conversation_id?: string
  doc_id?: string
  top_k?: number
}

export type CanvasAskCallback = (event: {
  type: string
  text?: string
  message_id?: string
  answer?: string
  sources?: Array<{
    id: number
    text: string
    score: number
    docId?: string
    task_id?: string
  }>
  error?: string
}) => void

/**
 * 调用图纸问答 SSE 流式接口 canvas_ask。
 * 每次服务端推送一个 SSE 事件，callback 会被调用一次。
 */
export async function canvasAskApi(
  req: CanvasAskRequest,
  callback: CanvasAskCallback,
): Promise<void> {
  const url = `${QA_BASE_URL}/canvas_ask`
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(req),
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const reader = response.body!.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data: ')) continue
      const dataStr = trimmed.slice(6).trim()
      if (!dataStr) continue
      try {
        const event = JSON.parse(dataStr)
        callback(event)
      }
      catch {
        // ignore parse errors
      }
    }
  }
}

// ─── Drawing Project QA ─────────────────────────────────────────────────────

export interface AddDrawingProjectMessageRequest {
  projectId: number
  buzTaskId?: string
  question: string
  answer: string
  sources?: string
}

export interface AddDrawingProjectMessageResponse {
  code: number
  msg: string
  data: { recordId: number } | null
}

/**
 * 调用 /drawingProject/addMessage 将问答记录入库。
 */
export async function addDrawingProjectMessageApi(
  req: AddDrawingProjectMessageRequest,
): Promise<void> {
  const response = await fetch(`${BASE_URL}/drawingProject/addMessage`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(req),
  })

  if (!response.ok) {
    throw new Error(`网络错误: ${response.status}`)
  }

  const result: AddDrawingProjectMessageResponse = await response.json()
  if (result.code !== 200) {
    throw new Error(result.msg || '问答记录入库失败')
  }
}
