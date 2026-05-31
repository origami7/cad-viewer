<template>
  <Teleport to="body">
    <Transition name="risk-modal">
      <div class="risk-modal-overlay" @click.self="emit('close')">
        <div class="risk-modal-box">

          <!-- ── Header ─────────────────────────────────────────────── -->
          <div class="modal-header" @mousedown="onHeaderMousedown">
            <div class="modal-title">AI风险项提示</div>
            <div class="modal-actions">
              <button class="modal-close-btn" @click="emit('close')">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </button>
            </div>
          </div>

          <!-- ── Body ─────────────────────────────────────────────── -->
          <div class="modal-body">

            <!-- 顶部操作按钮 -->
            <div class="action-bar">
              <el-button type="default" @click="onIgnoreAll">全部忽略</el-button>
              <el-button type="primary" @click="onConfirmAll">确认修改</el-button>
            </div>

            <!-- 加载状态 -->
            <div v-if="loading" class="loading-state">
              <el-icon class="is-loading"><Loading /></el-icon>
              <span>加载中...</span>
            </div>

            <!-- 空状态 -->
            <div v-else-if="!listData?.records?.length" class="empty-state">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#d9d9d9" stroke-width="1.2">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke-linecap="round" stroke-linejoin="round"/>
                <line x1="12" y1="9" x2="12" y2="13" stroke-linecap="round" stroke-linejoin="round"/>
                <line x1="12" y1="17" x2="12.01" y2="17" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              <p>暂无风险项</p>
            </div>

            <!-- 表格 -->
            <div v-else class="table-wrapper">
              <el-table
                :data="listData!.records"
                border
                :header-cell-style="{
                  background: '#d9e2ff',
                  color: '#333',
                  fontWeight: '600',
                  borderColor: '#c8d0e7',
                }"
                :cell-style="{ background: '#fff', color: '#333', borderColor: '#e8e8e8' }"
                style="width: 100%"
              >
                <el-table-column type="index" label="序号" width="60" align="center" />
                <el-table-column prop="system" label="专业" align="center" width="100" />
                <el-table-column prop="componentName" label="构件名称" align="center" min-width="140" />
                <el-table-column prop="problem" label="疑似问题" align="left" min-width="280" show-overflow-tooltip />
                <el-table-column label="应用" width="140" align="center">
                  <template #default="{ row }">
                    <div class="action-cell">
                      <button class="action-text-btn" @click="onModify(row)">修改</button>
                      <button class="action-text-btn" @click="onIgnore(row)">忽略</button>
                    </div>
                  </template>
                </el-table-column>
              </el-table>
            </div>

            <!-- 分页 -->
            <div v-if="listData && listData.total > 0" class="modal-pagination">
              <span class="pagination-info">
                第 {{ (currentPage - 1) * pageSize + 1 }}–{{ Math.min(currentPage * pageSize, listData.total) }} 条，共 {{ listData.total }} 条
              </span>
              <div class="pagination-controls">
                <el-button size="small" :disabled="currentPage <= 1" @click="currentPage = 1; fetchList()">首页</el-button>
                <el-button size="small" :disabled="currentPage <= 1" @click="currentPage--; fetchList()">
                  <el-icon><ArrowLeft /></el-icon>
                </el-button>
                <el-button
                  v-for="p in visiblePages"
                  :key="String(p)"
                  size="small"
                  :type="p === currentPage ? 'primary' : 'default'"
                  :disabled="p === '...'"
                @click="handlePageClick(p)"
                >
                  {{ p }}
                </el-button>
                <el-button size="small" :disabled="currentPage >= pageCount" @click="currentPage++; fetchList()">
                  <el-icon><ArrowRight /></el-icon>
                </el-button>
                <el-button size="small" :disabled="currentPage >= pageCount" @click="currentPage = pageCount; fetchList()">末页</el-button>
              </div>
            </div>
          </div>

        </div>
      </div>
    </Transition>

    <!-- ── 构件类型确认修改弹窗 ─────────────────────────────────────────── -->
    <Teleport to="body">
      <Transition name="risk-modal">
        <div v-if="modifyModalVisible" class="risk-modal-overlay" @click.self="modifyModalVisible = false">
          <div class="risk-modal-box modify-modal-box">

            <!-- Header -->
            <div class="modal-header">
              <div class="modal-title bold-title">构件类型确认</div>
              <div class="modal-actions">
                <button class="modal-close-btn" @click="modifyModalVisible = false">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </button>
              </div>
            </div>

            <!-- Form Body -->
            <div class="modify-form-body">
              <div class="form-row">
                <label class="form-label">
                  <span class="required-mark">*</span>构件名称
                </label>
                <el-input
                  v-model="modifyForm.componentName"
                  placeholder="请输入构件名称"
                  class="form-input"
                />
              </div>
              <div class="form-row">
                <label class="form-label">规格</label>
                <el-input
                  v-model="modifyForm.specification"
                  placeholder="请输入规格"
                  class="form-input"
                />
              </div>
              <div class="form-row">
                <label class="form-label">型号</label>
                <el-input
                  v-model="modifyForm.modelType"
                  placeholder="请输入型号"
                  class="form-input"
                />
              </div>
              <div class="form-row">
                <label class="form-label">材质</label>
                <el-input
                  v-model="modifyForm.material"
                  placeholder="请输入材质"
                  class="form-input"
                />
              </div>
              <div class="form-row">
                <label class="form-label">
                  <span class="required-mark">*</span>安装高度
                </label>
                <el-select
                  v-model="modifyForm.installHeight"
                  placeholder="请选择安装高度"
                  class="form-input"
                >
                  <el-option label="0.5m" value="0.5" />
                  <el-option label="1.0m" value="1.0" />
                  <el-option label="1.5m" value="1.5" />
                  <el-option label="2.0m" value="2.0" />
                  <el-option label="2.5m" value="2.5" />
                  <el-option label="3.0m" value="3.0" />
                  <el-option label="3.5m" value="3.5" />
                  <el-option label="4.0m" value="4.0" />
                </el-select>
              </div>
              <div class="form-row">
                <label class="form-label">系统类型</label>
                <el-select
                  v-model="modifyForm.systemType"
                  placeholder="请选择系统类型"
                  class="form-input"
                >
                  <el-option label="给水系统" value="给水系统" />
                  <el-option label="排水系统" value="排水系统" />
                  <el-option label="消防系统" value="消防系统" />
                  <el-option label="喷淋系统" value="喷淋系统" />
                  <el-option label="中水系统" value="中水系统" />
                </el-select>
              </div>
              <div class="form-row">
                <label class="form-label">连接方式</label>
                <el-select
                  v-model="modifyForm.connectionType"
                  placeholder="请选择连接方式"
                  class="form-input"
                >
                  <el-option label="法兰连接" value="法兰连接" />
                  <el-option label="焊接" value="焊接" />
                  <el-option label="螺纹连接" value="螺纹连接" />
                  <el-option label="卡箍连接" value="卡箍连接" />
                  <el-option label="热熔连接" value="热熔连接" />
                  <el-option label="粘接" value="粘接" />
                </el-select>
              </div>
              <div class="form-row">
                <label class="form-label">安装方式</label>
                <el-select
                  v-model="modifyForm.installMethod"
                  placeholder="请选择安装方式"
                  class="form-input"
                >
                  <el-option label="明装" value="明装" />
                  <el-option label="暗装" value="暗装" />
                  <el-option label="吊顶内安装" value="吊顶内安装" />
                  <el-option label="埋地安装" value="埋地安装" />
                  <el-option label="架空安装" value="架空安装" />
                </el-select>
              </div>
            </div>

            <!-- Footer -->
            <div class="modify-form-footer">
              <p class="form-tip">注：带星号的为必填项</p>
              <div class="footer-btns">
                <el-button @click="modifyModalVisible = false">取消</el-button>
                <el-button type="primary" :loading="modifyLoading" @click="handleModifySubmit">确认</el-button>
              </div>
            </div>

          </div>
        </div>
      </Transition>
    </Teleport>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ArrowLeft, ArrowRight, Loading } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { getRiskReportList, updateComponent, getComponentCenter, ProjectRiskReport, ComponentBatchUpdateParams, ComponentCenterDto } from '@/api/risk'
import { parseSingleCenter, parseDualCenter } from '@/utils/centerCoords'

// CAD viewer API（懒加载，避免 SSR 报错）
const AcApDocManager = (() => {
  try { return (window as any).__mlightcad_cad_simple_viewer?.AcApDocManager } catch { return null }
})()

const props = defineProps<{
  projectId: number
}>()

const emit = defineEmits<{
  close: []
  refresh: []
}>()

// ── Drag state ───────────────────────────────────────────────────────────────
const dragState = ref({
  dragging: false,
  left: 400,
  top: 80,
  startX: 0,
  startY: 0,
  startLeft: 0,
  startTop: 0,
})

function onHeaderMousedown(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('.modal-close-btn')) return
  dragState.value.dragging = true
  dragState.value.startX = e.clientX
  dragState.value.startY = e.clientY
  dragState.value.startLeft = dragState.value.left
  dragState.value.startTop = dragState.value.top
  document.addEventListener('mousemove', onMousemove)
  document.addEventListener('mouseup', onMouseup)
}

function onMousemove(e: MouseEvent) {
  if (!dragState.value.dragging) return
  dragState.value.left = dragState.value.startLeft + (e.clientX - dragState.value.startX)
  dragState.value.top = dragState.value.startTop + (e.clientY - dragState.value.startY)
}

function onMouseup() {
  dragState.value.dragging = false
  document.removeEventListener('mousemove', onMousemove)
  document.removeEventListener('mouseup', onMouseup)
}

const loading = ref(false)
const currentPage = ref(1)
const pageSize = ref(10)

const modifyModalVisible = ref(false)
const modifyLoading = ref(false)
const currentModifyRow = ref<ProjectRiskReport | null>(null)
const modifyForm = ref({
  componentName: '',
  specification: '',
  modelType: '',
  material: '',
  installHeight: '',
  systemType: '',
  connectionType: '',
  installMethod: '',
})

interface ListData {
  records: ProjectRiskReport[]
  total: number
  size: number
  current: number
  pages: number
}

const listData = ref<ListData | null>(null)

const pageCount = computed(() =>
  listData.value ? Math.max(1, Math.ceil(listData.value.total / pageSize.value)) : 1,
)

const visiblePages = computed<(number | string)[]>(() => {
  const total = pageCount.value
  const cur = currentPage.value
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages: (number | string)[] = [1]
  if (cur > 3) pages.push('...')
  for (let p = Math.max(2, cur - 1); p <= Math.min(total - 1, cur + 1); p++) {
    pages.push(p)
  }
  if (cur < total - 2) pages.push('...')
  pages.push(total)
  return pages
})

async function fetchList() {
  loading.value = true
  try {
    listData.value = await getRiskReportList({
      projectId: props.projectId,
      pageNum: currentPage.value,
      pageSize: pageSize.value,
    })
  }
  catch (err) {
    console.error('[RiskReportModal] fetchList failed:', err)
  }
  finally {
    loading.value = false
  }
}

function onIgnoreAll() {
  // TODO: 调用忽略全部接口
}

function onConfirmAll() {
  // TODO: 调用确认修改接口
}

function handlePageClick(p: number | string) {
  if (p === '...' || p === currentPage.value) return
  currentPage.value = p as number
  fetchList()
}

async function onModify(row: ProjectRiskReport) {
  currentModifyRow.value = row
  modifyForm.value = {
    componentName: row.componentName,
    specification: '',
    modelType: '',
    material: '',
    installHeight: '',
    systemType: '',
    connectionType: '',
    installMethod: '',
  }

  // 调用 getComponentCenter 获取构件坐标并导航画布
  try {
    const centers = await getComponentCenter(props.projectId, row.componentName)
    if (centers.length > 0) {
      navigateToCenter(centers[0])
    }
  }
  catch (err) {
    console.warn('[RiskReportModal] getComponentCenter 失败:', err)
  }

  modifyModalVisible.value = true
}

/** 根据中心坐标数据导航 CAD 画布 */
function navigateToCenter(item: ComponentCenterDto) {
  if (!item.center) return
  try {
    const view = AcApDocManager?.instance?.curView
    if (!view) {
      console.warn('[RiskReportModal] navigateToCenter: curView 不可用')
      return
    }
    const AcGeBox2d = (window as any).__mlightcad_data_model?.AcGeBox2d
    if (!AcGeBox2d) {
      console.warn('[RiskReportModal] navigateToCenter: AcGeBox2d 不可用')
      return
    }

    // 优先尝试解析双坐标（起点→终点）
    const dual = parseDualCenter(item.center)
    if (dual) {
      const pad = 200
      const box = new AcGeBox2d()
      box.set(
        { x: Math.min(dual[0].x, dual[1].x) - pad, y: Math.min(dual[0].y, dual[1].y) - pad },
        { x: Math.max(dual[0].x, dual[1].x) + pad, y: Math.max(dual[0].y, dual[1].y) + pad },
      )
      view.zoomTo(box, 1)
      console.log(`[RiskReportModal] 导航至线段 [(${dual[0].x}, ${dual[0].y}) → (${dual[1].x}, ${dual[1].y})]`)
      return
    }

    // 单坐标点
    const single = parseSingleCenter(item.center)
    if (!single) {
      console.warn('[RiskReportModal] center 解析失败:', item.center)
      return
    }
    const [x, y] = single
    const pad = 200
    const box = new AcGeBox2d()
    box.set({ x: x - pad, y: y - pad }, { x: x + pad, y: y + pad })
    view.zoomTo(box, 1)
    console.log(`[RiskReportModal] 导航至点 (${x}, ${y})`)
  }
  catch (err) {
    console.warn('[RiskReportModal] navigateToCenter 失败:', err)
  }
}

async function handleModifySubmit() {
  if (!modifyForm.value.componentName.trim()) {
    ElMessage.warning('请输入构件名称')
    return
  }
  if (!modifyForm.value.installHeight) {
    ElMessage.warning('请选择安装高度')
    return
  }
  if (!currentModifyRow.value) return

  const params: ComponentBatchUpdateParams = {
    projectId: props.projectId,
    componentName: currentModifyRow.value.componentName,
    newComponentName: modifyForm.value.componentName,
    specification: modifyForm.value.specification || undefined,
    model: modifyForm.value.modelType || undefined,
    material: modifyForm.value.material || undefined,
    installationHeight: modifyForm.value.installHeight,
  }

  modifyLoading.value = true
  try {
    await updateComponent(params)
    ElMessage.success('修改成功')
    modifyModalVisible.value = false
    emit('refresh')
    fetchList()
  }
  catch (err) {
    ElMessage.error(err instanceof Error ? err.message : '修改失败')
  }
  finally {
    modifyLoading.value = false
  }
}

function onIgnore(row: ProjectRiskReport) {
  // TODO: 调用忽略接口
  console.log('[RiskReportModal] ignore:', row)
}

onMounted(() => {
  fetchList()
})
</script>

<style scoped>
/* ── Overlay & Box ───────────────────────────────────────────────────────── */
.risk-modal-overlay {
  position: fixed;
  inset: 0;
  background: transparent;
  z-index: 2000;
}

.risk-modal-box {
  position: absolute;
  left: v-bind('`${dragState.left}px`');
  top: v-bind('`${dragState.top}px`');
  width: min(80vw, 960px);
  height: 70vh;
  background: #fff;
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);
}

/* ── Header ─────────────────────────────────────────────────────────────── */
.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid #e8e8e8;
  flex-shrink: 0;
  cursor: move;
  user-select: none;
}

.modal-title {
  font-size: 15px;
  font-weight: 600;
  color: #1a1a1a;
}

.modal-actions {
  display: flex;
  align-items: center;
}

.modal-close-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  background: transparent;
  border: 1px solid #e8e8e8;
  border-radius: 7px;
  color: #666;
  cursor: pointer;
  transition: all 0.2s;
  padding: 0;
}

.modal-close-btn:hover {
  background: #f0f0f0;
  color: #333;
}

/* ── Body ──────────────────────────────────────────────────────────────── */
.modal-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* ── Action Bar ────────────────────────────────────────────────────────── */
.action-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 20px;
  border-bottom: 1px solid #f0f0f0;
  flex-shrink: 0;
}

/* ── Loading / Empty ───────────────────────────────────────────────────── */
.loading-state,
.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: #999;
  font-size: 14px;
}

.empty-state p {
  margin: 0;
  color: #999;
  font-size: 14px;
}

/* ── Table ─────────────────────────────────────────────────────────────── */
.table-wrapper {
  flex: 1;
  overflow: auto;
  padding: 0 20px;
  min-height: 0;
}

/* ── Action Cell (应用列) ───────────────────────────────────────────────── */
.action-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
}

.action-text-btn {
  background: none;
  border: none;
  padding: 0;
  color: #1677ff;
  font-size: 13px;
  cursor: pointer;
  transition: opacity 0.15s, text-decoration 0.15s;
  line-height: 1;
}

.action-text-btn:hover {
  opacity: 0.75;
  text-decoration: underline;
}

.action-text-btn:active {
  opacity: 0.5;
}

/* ── Pagination ─────────────────────────────────────────────────────────── */
.modal-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 20px;
  border-top: 1px solid #f0f0f0;
  flex-shrink: 0;
  gap: 12px;
}

.pagination-info {
  font-size: 13px;
  color: #666;
  white-space: nowrap;
}

.pagination-controls {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

/* 重置分页按钮为浅色样式 */
.pagination-controls :deep(.el-button) {
  color: #333;
  background: #fff;
  border-color: #d9d9d9;
}

.pagination-controls :deep(.el-button:hover) {
  color: #1677ff;
  border-color: #1677ff;
  background: #fff;
}

.pagination-controls :deep(.el-button.is-disabled) {
  color: #bfbfbf;
  background: #fafafa;
  border-color: #d9d9d9;
}

/* ── Transitions ─────────────────────────────────────────────────────────── */
.risk-modal-enter-active,
.risk-modal-leave-active {
  transition: opacity 0.2s ease;
}

.risk-modal-enter-active .risk-modal-box,
.risk-modal-leave-active .risk-modal-box {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.risk-modal-enter-from,
.risk-modal-leave-to {
  opacity: 0;
}

.risk-modal-enter-from .risk-modal-box,
.risk-modal-leave-to .risk-modal-box {
  transform: scale(0.96);
  opacity: 0;
}

/* ── Modify Modal ──────────────────────────────────────────────────────────────── */
.modify-modal-box {
  width: auto;
  min-width: 460px;
  max-width: 520px;
  height: auto;
  border-radius: 12px;
}

.bold-title {
  font-weight: 700;
}

.modify-form-body {
  padding: 24px 28px 8px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.form-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.form-label {
  flex-shrink: 0;
  width: 80px;
  font-size: 14px;
  color: #333;
  text-align: right;
  white-space: nowrap;
}

.form-input {
  flex: 1;
}

.form-input:deep(.el-input__wrapper),
.form-input:deep(.el-select__wrapper) {
  background-color: #fff !important;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.07) inset !important;
  border-radius: 6px;
  color: #333;
}

.form-input:deep(.el-input__inner),
.form-input:deep(.el-select__placeholder) {
  color: #333 !important;
}

.form-input:deep(.el-select__caret) {
  color: #666 !important;
}

.form-input:deep(.el-input__wrapper:hover),
.form-input:deep(.el-select__wrapper:hover) {
  box-shadow: 0 0 0 1px rgba(64, 158, 255, 0.4) inset !important;
}

.form-input:deep(.el-input__wrapper.is-focus),
.form-input:deep(.el-select__wrapper.is-focus) {
  box-shadow: 0 0 0 1px #409eff inset !important;
}

.form-input:deep(.el-select-dropdown__item) {
  color: #333;
}

.form-input:deep(.el-select-dropdown__item.hover),
.form-input:deep(.el-select-dropdown__item:hover) {
  background-color: #f5f7fa;
}

.form-input:deep(.el-select-dropdown__item.is-selected) {
  color: #409eff;
  font-weight: 600;
}

.required-mark {
  color: #ff4d4f;
  margin-right: 2px;
  font-weight: 600;
}

.modify-form-footer {
  padding: 8px 28px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-tip {
  margin: 0;
  font-size: 12px;
  color: #999;
}

.footer-btns {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
