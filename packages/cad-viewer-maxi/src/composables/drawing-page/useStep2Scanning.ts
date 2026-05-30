/**
 * Step2 主体构件识别阶段的"漫游式局部搜索"动画效果
 *
 * 核心逻辑：
 * - 当 step2 (主体构件识别) 进入 running 状态时启动
 * - 从 canvasList 中筛选 category === 1 (平面图) 的图框
 * - 根据 step2 的 estimatedDuration 平均分配每个图框的扫描时间
 * - 逐帧推进：每次切换到一个新的图框时通知外部（通过回调）
 * - 当 step2 完成或 canvasList 为空时停止
 */

import { ref, computed, watch, onUnmounted } from 'vue'
import type { CanvasDto } from '@/api/project'

export interface Step2ScanState {
  /** 是否正在等待图纸加载 */
  waiting: boolean
  /** 是否正在进行扫描 */
  active: boolean
  /** 当前扫描到的帧索引 (0-based) */
  currentIndex: number
  /** 当前正在扫描的图框数据 */
  currentCanvas: CanvasDto | null
  /** 平面图总数量 */
  totalFrames: number
  /** 当前扫描进度百分比 (0-100) */
  progress: number
  /** 图框坐标 [x1, y1, x2, y2] */
  highlightBounds: [number, number, number, number] | null
}

export interface Step2ScanCallbacks {
  onScanFrame?: (canvas: CanvasDto, index: number, total: number) => void
  onScanComplete?: () => void
}

export function useStep2Scanning(
  canvasListRef: { value: CanvasDto[] },
  step2Running: () => boolean,
  step2EstimatedDuration: number, // seconds
  callbacks: Step2ScanCallbacks = {},
) {
  // ─── 状态 ───────────────────────────────────────────────────────────────
  const state = ref<Step2ScanState>({
    waiting: false,
    active: false,
    currentIndex: -1,
    currentCanvas: null,
    totalFrames: 0,
    progress: 0,
    highlightBounds: null,
  })

  // ─── 内部变量 ───────────────────────────────────────────────────────────
  let scanTimer: ReturnType<typeof setTimeout> | null = null
  let stopped = false
  let prevRunning = false
  let startDelayTimer: ReturnType<typeof setTimeout> | null = null
  // 标记是否正在等待图纸列表加载（15s 延迟到期但 canvasList 尚未就绪）
  let waitingForCanvas = false

  // Step2 开始 running 后延迟 15 秒再启动扫描（等待后端实际开始处理）
  const SCAN_START_DELAY = 15000
  // 如果图纸未加载，最多再等待 60 秒
  const CANVAS_WAIT_TIMEOUT = 60000

  // ─── 筛选 category === 1 的平面图 ─────────────────────────────────────
  const category1Canvases = computed(() => {
    return canvasListRef.value.filter((c) => c.category === 1 && c.picFrame?.length === 4)
  })

  // 每个图框的扫描时长（ms），根据 step2 estimatedDuration 平均分配
  const timePerFrame = computed(() => {
    const count = category1Canvases.value.length
    if (count === 0 || step2EstimatedDuration === 0) return 0
    return (step2EstimatedDuration * 1000) / count
  })

  // ─── 扫描推进 ───────────────────────────────────────────────────────────
  function advanceScan() {
    if (stopped) return

    const canvases = category1Canvases.value
    const nextIndex = state.value.currentIndex + 1

    // 所有帧扫描完毕，等待 step2 完成信号
    if (nextIndex >= canvases.length) {
      return
    }

    const nextCanvas = canvases[nextIndex]
    const bounds = nextCanvas.picFrame as [number, number, number, number]

    // 更新状态
    state.value = {
      ...state.value,
      currentIndex: nextIndex,
      currentCanvas: nextCanvas,
      progress: Math.round((nextIndex / canvases.length) * 100),
      highlightBounds: bounds,
    }

    // 通知外部（用于执行 zoomTo）
    callbacks.onScanFrame?.(nextCanvas, nextIndex, canvases.length)

    // 设置下一个帧的定时器
    const interval = timePerFrame.value
    scanTimer = setTimeout(() => {
      advanceScan()
    }, interval)
  }

  function startScanning() {
    const canvases = category1Canvases.value

    // 如果图纸列表为空，等待图纸加载（最多等待 CANVAS_WAIT_TIMEOUT）
    if (canvases.length === 0 && canvasListRef.value.length === 0) {
      console.log('[useStep2Scanning] 图纸列表为空，等待加载...')
      waitingForCanvas = true
      state.value = { ...state.value, waiting: true }
      // 使用 setTimeout 轮询检查图纸列表，最多重试 CANVAS_WAIT_TIMEOUT
      pollForCanvas()
      return
    }

    // 有 category=1 图纸但为空，跳过扫描
    if (canvases.length === 0) {
      console.log('[useStep2Scanning] 无 category=1 的平面图，跳过扫描')
      waitingForCanvas = false
      state.value = { ...state.value, waiting: false }
      return
    }

    waitingForCanvas = false
    stopped = false
    const firstCanvas = canvases[0]
    const bounds = firstCanvas.picFrame as [number, number, number, number]

    state.value = {
      ...state.value,
      waiting: false,
      active: true,
      currentIndex: 0,
      currentCanvas: firstCanvas,
      totalFrames: canvases.length,
      progress: 0,
      highlightBounds: bounds,
    }

    // 通知外部（用于执行 zoomTo）
    callbacks.onScanFrame?.(firstCanvas, 0, canvases.length)

    // 推进扫描
    advanceScan()
    console.log(`[useStep2Scanning] 启动扫描，共 ${canvases.length} 个平面图，每帧约 ${Math.round(timePerFrame.value)}ms`)
  }

  /**
   * 轮询等待图纸列表加载
   */
  let canvasPollTimer: ReturnType<typeof setTimeout> | null = null
  let canvasPollElapsed = 0

  function pollForCanvas() {
    if (stopped || !waitingForCanvas) return

    const canvases = category1Canvases.value
    if (canvases.length > 0) {
      // 图纸已加载，启动扫描
      waitingForCanvas = false
      clearTimeout(canvasPollTimer!)
      canvasPollTimer = null
      startScanning()
      return
    }

    canvasPollElapsed += 2000
    if (canvasPollElapsed >= CANVAS_WAIT_TIMEOUT) {
      console.warn('[useStep2Scanning] 等待图纸加载超时，跳过扫描')
      waitingForCanvas = false
      state.value = { ...state.value, waiting: false }
      clearTimeout(canvasPollTimer!)
      canvasPollTimer = null
      return
    }

    canvasPollTimer = setTimeout(pollForCanvas, 2000)
  }

  function stopScanning() {
    stopped = true
    if (scanTimer !== null) {
      clearTimeout(scanTimer)
      scanTimer = null
    }
    if (startDelayTimer !== null) {
      clearTimeout(startDelayTimer)
      startDelayTimer = null
    }
    if (canvasPollTimer !== null) {
      clearTimeout(canvasPollTimer)
      canvasPollTimer = null
    }
    const wasActive = state.value.active
    state.value = {
      waiting: false,
      active: false,
      currentIndex: -1,
      currentCanvas: null,
      totalFrames: state.value.totalFrames,
      progress: wasActive ? 100 : state.value.progress,
      highlightBounds: null,
    }
    if (wasActive) {
      callbacks.onScanComplete?.()
    }
    console.log('[useStep2Scanning] 扫描已停止')
  }

  // ─── 监听 step2 状态变化 ───────────────────────────────────────────────
  watch(
    () => step2Running(),
    (running) => {
      // step2 从非 running → running：延迟 15s 后启动扫描
      if (running && !prevRunning) {
        console.log(`[useStep2Scanning] 检测到 Step2 开始，${SCAN_START_DELAY / 1000}s 后启动漫游扫描...`)
        // 显示等待状态
        state.value = {
          ...state.value,
          waiting: true,
          active: false,
        }
        startDelayTimer = setTimeout(() => {
          state.value = { ...state.value, waiting: false }
          startScanning()
        }, SCAN_START_DELAY)
      }
      // step2 从 running → 完成/失败：停止扫描
      else if (!running && prevRunning) {
        // 清除延迟启动定时器
        if (startDelayTimer !== null) {
          clearTimeout(startDelayTimer)
          startDelayTimer = null
        }
        stopScanning()
      }
      prevRunning = running
    },
    { immediate: true },
  )

  // ─── 清理 ───────────────────────────────────────────────────────────────
  onUnmounted(() => {
    stopScanning()
  })

  return {
    /** 扫描状态 */
    scanState: state,
    /** category=1 的平面图列表 */
    category1Canvases,
    /** 每个图框分配的扫描时长(ms) */
    timePerFrame,
    /** 手动启动扫描 */
    startScanning,
    /** 手动停止扫描 */
    stopScanning,
  }
}
