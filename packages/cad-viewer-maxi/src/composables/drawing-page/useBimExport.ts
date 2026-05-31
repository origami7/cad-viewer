/**
 * BIM 模型导出
 *
 * 流程：bimCreate → 轮询 bimQuery（每 5s）→ 成功后回调返回 bimUrl / bimReportUrl
 */

import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { bimCreate, bimQuery, type BimProjectInfo } from '@/api/bim'

export interface BimCardPayload {
  title: string
  subtitle: string
  bimUrl: string | null
  bimReportUrl: string | null
}

const POLL_INTERVAL = 10000
const MAX_POLL_ROUNDS = 100

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

export function useBimExport() {
  const generatingBim = ref(false)
  let bimPollTimer: ReturnType<typeof setTimeout> | null = null

  function abortBimPoll() {
    if (bimPollTimer !== null) {
      clearTimeout(bimPollTimer)
      bimPollTimer = null
    }
  }

  /**
   * 触发生成 BIM 模型并轮询结果
   * @param projectId 项目 ID
   * @param onSuccess 成功后回调，外部负责追加消息卡片
   */
  async function startBimExport(
    projectId: number,
    onSuccess: (payload: BimCardPayload) => void,
  ) {
    if (generatingBim.value) return

    generatingBim.value = true
    abortBimPoll()

    try {
      await bimCreate(projectId)
      await pollBimUntilDone(projectId, onSuccess)
    }
    catch (err) {
      ElMessage.error((err as Error).message || '生成BIM模型失败')
    }
    finally {
      generatingBim.value = false
    }
  }

  async function pollBimUntilDone(
    projectId: number,
    onSuccess: (payload: BimCardPayload) => void,
  ) {
    for (let round = 0; round < MAX_POLL_ROUNDS; round++) {
      await delay(POLL_INTERVAL)

      const detail = await bimQuery(projectId)

      // bimStatus: 0=未生成, 1=成功, 2=生成中
      if (detail.data?.bimStatus === 1) {
        const info: BimProjectInfo = detail.data
        onSuccess({
          title: info.projectName,
          subtitle: 'BIM模型已生成，点击查看三维模型或下载报告',
          bimUrl: info.bimUrl,
          bimReportUrl: info.bimReportUrl,
        })
        ElMessage.success('BIM模型生成成功')
        return
      }

      if (detail.data?.bimStatus === 2) {
        // 仍在生成中，继续轮询
        continue
      }

      // bimStatus === 0 或未定义：未开始或异常，停止轮询
      ElMessage.error('BIM模型生成失败，请稍后重试')
      return
    }

    ElMessage.warning('BIM模型生成超时，请稍后刷新重试')
  }

  return {
    generatingBim,
    startBimExport,
    abortBimPoll,
  }
}
