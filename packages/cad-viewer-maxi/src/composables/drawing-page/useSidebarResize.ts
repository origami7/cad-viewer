/**
 * Resizable panel via drag-to-resize.
 *
 * Usage:
 * ```ts
 * const { width, isDragging, startResize } = useSidebarResize({
 *   initial: 380,
 *   min: 300,
 *   max: 800,
 * })
 * ```
 */

import { onUnmounted, ref, type Ref } from 'vue'

export interface UseSidebarResizeOptions {
  /** Initial width in px. Default: 300 */
  initial?: number
  /** Minimum width in px. Default: 200 */
  min?: number
  /** Maximum width in px. Default: Infinity */
  max?: number
}

export interface UseSidebarResizeReturn {
  /** Current panel width in px */
  width: Ref<number>
  /** Whether the user is currently dragging the handle */
  isDragging: Ref<boolean>
  /** Call this in the handle's `@mousedown` handler */
  startResize: (e: MouseEvent) => void
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function useSidebarResize(options: UseSidebarResizeOptions = {}): UseSidebarResizeReturn {
  const { initial = 300, min = 200, max = Infinity } = options

  const width = ref(initial)
  const isDragging = ref(false)

  let startX = 0
  let startW = 0

  function onMove(e: MouseEvent) {
    const delta = e.clientX - startX
    width.value = clamp(startW + delta, min, max)
  }

  function onEnd() {
    isDragging.value = false
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onEnd)
  }

  function startResize(e: MouseEvent) {
    isDragging.value = true
    startX = e.clientX
    startW = width.value
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onEnd)
  }

  /** Safety cleanup in case the component unmounts mid-drag */
  onUnmounted(() => {
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onEnd)
  })

  return { width, isDragging, startResize }
}
