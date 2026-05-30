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
    if (canvases.length === 0) {
      console.log('[useStep2Scanning] 无 category=1 的平面图，跳过扫描')
      return
    }

    stopped = false
    const firstCanvas = canvases[0]
    const bounds = firstCanvas.picFrame as [number, number, number, number]

    state.value = {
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

  function stopScanning() {
    stopped = true
    if (scanTimer !== null) {
      clearTimeout(scanTimer)
      scanTimer = null
    }
    const wasActive = state.value.active
    state.value = {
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
      // step2 从非 running → running：启动扫描
      if (running && !prevRunning) {
        startScanning()
      }
      // step2 从 running → 完成/失败：停止扫描
      else if (!running && prevRunning) {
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
