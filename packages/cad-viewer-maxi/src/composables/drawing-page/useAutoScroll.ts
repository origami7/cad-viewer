/**
 * 消息列表 / 日志区域自动滚动到底部
 *
 * - 监听 messages.length 或 logs.length 变化
 * - 只要有新消息就无条件滚动到底部
 * - 内部使用 nextTick 确保 DOM 更新后再执行
 */

import { ref, watch, nextTick } from 'vue'

export function useAutoScroll(targetRef: ReturnType<typeof ref<HTMLElement | null>>) {
  watch(
    () => void 0, // 占位，调用方自行触发
    async () => {
      await nextTick()
      const el = targetRef.value
      if (!el) return
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    },
  )
}

/** 更直接的使用方式：传入要监听的长度数组 */
export function useAutoScrollOnLength(
  targetRef: ReturnType<typeof ref<HTMLElement | null>>,
  ...lengthGetters: (() => number)[]
) {
  watch(
    lengthGetters as unknown as never,
    async () => {
      await nextTick()
      const el = targetRef.value
      if (!el) return
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    },
  )
}
