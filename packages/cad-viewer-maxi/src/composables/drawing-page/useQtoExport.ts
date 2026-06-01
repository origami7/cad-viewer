/**
 * 工程量清单导出（生成 Excel）
 *
 * 流程：qtoCreate → 轮询 qtoQuery（每 3s）→ 成功后通过回调返回 excelUrl
 */

import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { qtoCreate, qtoQuery } from '@/api/project'

export interface QtoCardPayload {
  title: string
  excelUrl: string
  subtitle: string
}

const POLL_INTERVAL = 5000
const MAX_POLL_ROUNDS = 100

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

export function useQtoExport() {
  const generatingBill = ref(false)
  let qtoPollTimer: ReturnType<typeof setTimeout> | null = null

  function abortQtoPoll() {
    if (qtoPollTimer !== null) {
      clearTimeout(qtoPollTimer)
      qtoPollTimer = null
    }
  }

  /**
   * 触发生成清单并轮询结果
   * @param projectId 项目 ID
   * @param onSuccess 成功后回调，外部负责追加消息卡片
   */
  async function startExport(
    projectId: number,
    onSuccess: (payload: QtoCardPayload) => void,
  ) {
    if (generatingBill.value) return

    generatingBill.value = true
    abortQtoPoll()

    try {
      await qtoCreate(projectId)
      await pollQtoUntilDone(projectId, onSuccess)
    }
    catch (err) {
      ElMessage.error((err as Error).message || '生成工程量清单失败')
    }
    finally {
      generatingBill.value = false
    }
  }

  async function pollQtoUntilDone(
    projectId: number,
    onSuccess: (payload: QtoCardPayload) => void,
  ) {
    for (let round = 0; round < MAX_POLL_ROUNDS; round++) {
      await delay(POLL_INTERVAL)

      const detail = await qtoQuery(projectId)

      if (detail.qtoStatus === 1) {
        if (detail.mainBillExcelUrl) {
          onSuccess({
            title: detail.mainBill ?? '工程量清单',
            excelUrl: detail.mainBillExcelUrl,
            subtitle: '已生成工程量清单，点击查看或下载 Excel 文件',
          })
          ElMessage.success('工程量清单生成成功')
        }
        else {
          ElMessage.warning('工程量清单已生成，但未返回下载链接')
        }
        return
      }

      if (detail.qtoStatus === 2) {
        ElMessage.error('工程量清单生成失败，请稍后重试')
        return
      }

      // qtoStatus === 0，继续轮询
    }

    ElMessage.warning('工程量清单生成超时，请稍后刷新重试')
  }

  return {
    generatingBill,
    startExport,
    abortQtoPoll,
  }
}
