<script setup lang="ts">
import { ref, shallowRef, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { getFloorList } from '@/api/floor'
import type { FloorRecord } from '@/api/floor'

// ─── Tree node types ──────────────────────────────────────────────────────────

interface TreeNode {
  id: string
  name: string
  level: 'building' | 'system' | 'floor'
  children?: TreeNode[]
  floorId?: number
  floorRecord?: FloorRecord
  isFloorSelectable?: boolean
}

// ─── Props / Emits ────────────────────────────────────────────────────────────

const props = defineProps<{
  modelValue: boolean
  projectId: number
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: [floor: FloorRecord]
}>()

// ─── State ────────────────────────────────────────────────────────────────────

const loading = ref(false)
const treeData = shallowRef<TreeNode[]>([])
const selectedFloorId = ref<number | null>(null)
const isPolling = ref(false)
let pollTimer: ReturnType<typeof setTimeout> | null = null

const confirmDisabled = computed(() => selectedFloorId.value === null)

// ─── Data fetching ────────────────────────────────────────────────────────────

async function loadFloors() {
  selectedFloorId.value = null
  loading.value = true
  try {
    const data = await getFloorList({ projectId: props.projectId, pageSize: 999 })
    if (!data?.records?.length) {
      treeData.value = []
      startPolling()
      return
    }
    treeData.value = buildTree(data.records)
    const hasSelectable = treeData.value.some(b =>
      b.children?.some(s =>
        s.children?.some(f => f.isFloorSelectable)
      )
    )
    if (!hasSelectable) {
      startPolling()
    }
  }
  catch (err) {
    ElMessage.error(err instanceof Error ? err.message : '加载楼层数据失败')
  }
  finally {
    loading.value = false
  }
}

// ─── Tree builder ─────────────────────────────────────────────────────────────

function buildTree(records: FloorRecord[]): TreeNode[] {
  const buildingMap = new Map<string, Map<string, FloorRecord[]>>()

  for (const rec of records) {
    const bKey = rec.buildName || '未知楼栋'
    if (!buildingMap.has(bKey)) buildingMap.set(bKey, new Map())

    const systems = inferSystems(rec)
    for (const sysName of systems) {
      const sysMap = buildingMap.get(bKey)!
      if (!sysMap.has(sysName)) sysMap.set(sysName, [])
      sysMap.get(sysName)!.push(rec)
    }
  }

  return Array.from(buildingMap.entries())
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([bName, sysMap]) => ({
      id: `b-${bName}`,
      name: bName,
      level: 'building' as const,
      children: Array.from(sysMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([sName, recs]) => ({
          id: `s-${bName}-${sName}`,
          name: sName,
          level: 'system' as const,
          children: recs
            .sort((a, b) => a.floorName.localeCompare(b.floorName, undefined, { numeric: true }))
            .map(rec => ({
              id: `f-${rec.id}`,
              name: rec.floorName,
              level: 'floor' as const,
              floorId: rec.id,
              floorRecord: rec,
              isFloorSelectable: !!(rec.ifcWaterJson || rec.ifcElectricJson || rec.ifcSomokeJson),
            })),
        })),
    }))
}

function inferSystems(rec: FloorRecord): string[] {
  const systems: string[] = []
  if (rec.ifcWater || rec.ifcWaterJson) systems.push('水系统')
  if (rec.ifcElectric || rec.ifcElectricJson) systems.push('电系统')
  if (rec.ifcSomoke || rec.ifcSomokeJson) systems.push('烟系统')
  if (systems.length === 0) systems.push('喷淋系统')
  return systems
}

// ─── Handlers ────────────────────────────────────────────────────────────────

function onSelectFloor(floorId: number) {
  selectedFloorId.value = floorId
}

function handleConfirm() {
  if (selectedFloorId.value === null) return
  const floor = findFloorNode(treeData.value, selectedFloorId.value)
  if (floor?.floorRecord) emit('confirm', floor.floorRecord)
  emit('update:modelValue', false)
}

function handleCancel() {
  emit('update:modelValue', false)
}

function findFloorNode(nodes: TreeNode[], id: number): TreeNode | null {
  for (const node of nodes) {
    if (node.floorId === id) return node
    if (node.children) {
      const found = findFloorNode(node.children, id)
      if (found) return found
    }
  }
  return null
}

function startPolling() {
  isPolling.value = true
  pollTimer = setTimeout(() => {
    loadFloors()
  }, 3000)
}

function stopPolling() {
  isPolling.value = false
  if (pollTimer !== null) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
}

onBeforeUnmount(() => {
  stopPolling()
})

// ─── Watch: open / reload ────────────────────────────────────────────────────

watch(
  () => props.modelValue,
  (open) => {
    if (open) loadFloors()
  },
)

onMounted(() => {
  if (props.modelValue) loadFloors()
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div v-if="modelValue" class="modal-overlay" @click.self="handleCancel">
        <div class="modal-content">
          <!-- Header -->
          <div class="modal-header">
            <h2 class="modal-title">三维查看</h2>
            <button class="modal-close" @click="handleCancel">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>

          <!-- Body -->
          <div class="modal-body">
            <!-- Loading -->
            <div v-if="loading" class="loading-state">
              <div class="spinner" />
              <span>加载中...</span>
            </div>

            <!-- Empty -->
            <div v-else-if="treeData.length === 0" class="empty-state">
              暂无楼层数据
            </div>

            <!-- Tree -->
            <div v-else class="tree-container">
              <ul class="tree-list">
                <template v-for="building in treeData" :key="building.id">
                  <!-- Building -->
                  <li class="tree-item tree-item--building">
                    <span class="tree-label">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" stroke-linecap="round" stroke-linejoin="round"/>
                        <polyline points="9 22 9 12 15 12 15 22" stroke-linecap="round" stroke-linejoin="round"/>
                      </svg>
                      {{ building.name }}
                    </span>
                    <ul class="tree-list tree-list--nested">
                      <template v-for="system in building.children" :key="system.id">
                        <!-- System -->
                        <li class="tree-item tree-item--system">
                          <span class="tree-label">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                              <circle cx="12" cy="12" r="3" stroke-linecap="round" stroke-linejoin="round"/>
                              <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            {{ system.name }}
                          </span>
                          <ul class="tree-list tree-list--nested">
                            <template v-for="floor in system.children" :key="floor.id">
                              <!-- Floor -->
                              <li
                                class="tree-item tree-item--floor"
                                :class="{
                                  'tree-item--selected': selectedFloorId === floor.floorId,
                                  'tree-item--disabled': !floor.isFloorSelectable
                                }"
                              >
                                <label class="floor-option">
                                  <span
                                    class="radio-custom"
                                    :class="{ 'radio-custom--checked': selectedFloorId === floor.floorId }"
                                    @click.stop="floor.isFloorSelectable ? onSelectFloor(floor.floorId!) : ElMessage.warning('该楼层数据正在生成中，请稍候')"
                                  />
                                  <span class="floor-name">{{ floor.name }}</span>
                                  <span v-if="!floor.isFloorSelectable" class="floor-badge">生成中</span>
                                </label>
                              </li>
                            </template>
                          </ul>
                        </li>
                      </template>
                    </ul>
                  </li>
                </template>
              </ul>
            </div>

            <!-- Hint -->
            <p class="hint-text">
              <span v-if="isPolling">楼层数据生成中，3秒后自动刷新...</span>
              <span v-else>目前仅支持单楼层三维模型的查看，请选择楼层后点击确认</span>
            </p>
          </div>

          <!-- Footer -->
          <div class="modal-footer">
            <button class="btn-secondary" @click="handleCancel">取消</button>
            <button class="btn-primary" :disabled="confirmDisabled" @click="handleConfirm">确定</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* ── Overlay & Container ────────────────────────────────────────────────── */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(15, 23, 42, 0.5);
}

.modal-content {
  position: relative;
  width: 100%;
  max-width: 480px;
  margin: 1rem;
  border-radius: 1rem;
  background-color: #ffffff;
  box-shadow: 0 24px 80px rgba(15, 23, 42, 0.25);
  overflow: hidden;
}

/* ── Header ─────────────────────────────────────────────────────────────── */
.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid #eef2f7;
}

.modal-title {
  font-size: 1.0625rem;
  font-weight: 500;
  color: #0f172a;
  margin: 0;
}

.modal-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 0.5rem;
  color: #94a3b8;
  background-color: transparent;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
}

.modal-close:hover {
  color: #0f172a;
  background-color: #f1f5f9;
}

/* ── Body ──────────────────────────────────────────────────────────────── */
.modal-body {
  padding: 1.25rem 1.5rem;
  max-height: 65vh;
  overflow-y: auto;
}

/* ── Loading / Empty ──────────────────────────────────────────────────── */
.loading-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 3rem 0;
  color: #94a3b8;
  font-size: 0.875rem;
}

.spinner {
  width: 28px;
  height: 28px;
  border: 3px solid #e2e8f0;
  border-top-color: #1a56db;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.empty-state {
  padding: 3rem 0;
  text-align: center;
  color: #94a3b8;
  font-size: 0.875rem;
}

/* ── Tree ──────────────────────────────────────────────────────────────── */
.tree-container {
  border: 1px solid #e2e8f0;
  border-radius: 0.75rem;
  overflow: hidden;
}

.tree-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.tree-list--nested {
  padding-left: 1.25rem;
}

.tree-item {
  border-bottom: 1px solid #eef2f7;
}

.tree-item:last-child {
  border-bottom: none;
}

.tree-label {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0.625rem 1rem;
  font-size: 0.875rem;
  color: #374151;
  user-select: none;
}

.tree-item--building .tree-label {
  font-weight: 600;
  color: #0f172a;
  background-color: #f8fafc;
}

.tree-item--system .tree-label {
  font-weight: 500;
  color: #475569;
}

.tree-item--floor {
  cursor: pointer;
}

.tree-item--floor.tree-item--disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.tree-item--floor .tree-label {
  padding: 0.5rem 1rem;
}

.tree-item--floor:hover {
  background-color: #f0f7ff;
}

.tree-item--selected {
  background-color: #eff6ff;
}

.tree-item--selected .floor-name {
  color: #1a56db;
  font-weight: 500;
}

/* ── Floor radio ────────────────────────────────────────────────────────── */
.floor-option {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  width: 100%;
}

.floor-name {
  font-size: 0.875rem;
  color: #374151;
}

.floor-badge {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 500;
  background-color: #fef3c7;
  color: #d97706;
}

.radio-custom {
  width: 18px;
  height: 18px;
  border: 2px solid #d1d5db;
  border-radius: 50%;
  flex-shrink: 0;
  transition: border-color 0.2s ease, background-color 0.2s ease;
  position: relative;
}

.radio-custom::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: #ffffff;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.radio-custom--checked {
  border-color: #1a56db;
  background-color: #1a56db;
}

.radio-custom--checked::after {
  opacity: 1;
}

/* ── Hint text ─────────────────────────────────────────────────────────── */
.hint-text {
  margin: 1rem 0 0;
  font-size: 0.8125rem;
  color: #94a3b8;
  line-height: 1.6;
}

/* ── Footer ────────────────────────────────────────────────────────────── */
.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1rem 1.5rem;
  border-top: 1px solid #eef2f7;
}

.btn-primary,
.btn-secondary {
  padding: 0.5625rem 1.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  transition: all 0.3s ease;
  border: none;
  cursor: pointer;
  border-radius: 0.75rem;
}

.btn-primary {
  background-color: #1a56db;
  color: #ffffff;
}

.btn-primary:hover:not(:disabled) {
  background-color: #1e40af;
}

.btn-primary:disabled {
  background-color: #93c5fd;
  cursor: not-allowed;
}

.btn-secondary {
  background-color: #ffffff;
  color: #64748b;
  border: 1px solid #e2e8f0;
}

.btn-secondary:hover {
  color: #1a56db;
  border-color: #1a56db;
  background-color: #f0f7ff;
}

/* ── Transition ─────────────────────────────────────────────────────────── */
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: all 0.3s ease;
}

.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}

.modal-fade-enter-from .modal-content,
.modal-fade-leave-to .modal-content {
  transform: scale(0.96);
}
</style>
