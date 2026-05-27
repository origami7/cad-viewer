<script setup lang="ts">
import { ref, shallowRef, computed, watch } from 'vue'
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

/** Whether the "confirm" button should be enabled */
const confirmDisabled = computed(() => selectedFloorId.value === null)

// ─── Data fetching ────────────────────────────────────────────────────────────

async function loadFloors() {
  selectedFloorId.value = null
  loading.value = true
  try {
    const data = await getFloorList({ projectId: props.projectId, pageSize: 999 })
    if (!data?.records?.length) {
      treeData.value = []
      return
    }
    treeData.value = buildTree(data.records)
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
            })),
        })),
    }))
}

function inferSystems(rec: FloorRecord): string[] {
  const systems: string[] = []
  if (rec.ifcWater || rec.ifcWaterJson) systems.push('消火栓系统')
  if (rec.ifcElectric || rec.ifcElectricJson) systems.push('电气系统')
  if (rec.ifcSomoke || rec.ifcSomokeJson) systems.push('气体灭火系统')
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

// ─── Watch: open / reload ────────────────────────────────────────────────────

watch(
  () => props.modelValue,
  (open) => {
    if (open) loadFloors()
  },
)
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="三维查看"
    width="500px"
    :close-on-click-modal="false"
    class="ifc-viewer-modal"
    @update:model-value="emit('update:modelValue', $event)"
    @close="handleCancel"
  >
    <!-- Tree table -->
    <div class="tree-wrap" v-loading="loading" element-loading-text="加载中...">
      <el-table
        :data="treeData"
        :row-key="(row: TreeNode) => row.id"
        :tree-props="{ children: 'children' }"
        :default-expand-all="true"
        border
        size="small"
        class="ifc-tree-table"
      >
        <el-table-column prop="name" label="图层构件" min-width="300" />

        <el-table-column label="显示图元" width="100" align="center">
          <template #default="{ row }">
            <el-radio
              v-if="row.level === 'floor'"
              v-model="selectedFloorId"
              :value="row.floorId"
              @change="onSelectFloor(row.floorId!)"
            >&nbsp;</el-radio>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="!loading && treeData.length === 0" class="empty-state">
        暂无楼层数据
      </div>
    </div>

    <!-- Hint text -->
    <p class="hint-text">
      注：目前仅支持单楼层三维模型的查看，请选择单楼层后点击确认
    </p>

    <template #footer>
      <el-button @click="handleCancel">取消</el-button>
      <el-button type="primary" :disabled="confirmDisabled" @click="handleConfirm">
        确定
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.tree-wrap {
  max-height: 420px;
  overflow-y: auto;
}

.ifc-tree-table {
  font-size: 13px;
}

.ifc-tree-table :deep(.el-table__header-wrapper th) {
  background-color: #e8f4ff;
  color: #333;
}

.empty-state {
  padding: 32px 0;
  text-align: center;
  color: #999;
  font-size: 13px;
}

.hint-text {
  margin: 12px 0 0;
  font-size: 12px;
  color: #666;
  line-height: 1.6;
}
</style>
