<template>
  <div :class="['checklist-sidebar', { collapsed: collapsed }]">
    <!-- 侧边栏顶部操作条 -->
    <div class="sidebar-header">
      <el-icon class="toggle-sidebar-btn" :class="{ 'is-collapsed': isCollapsed }" @click="toggleCollapse">
        <Fold />
      </el-icon>
    </div>

    <!-- 主内容区（折叠时隐藏） -->
    <div v-if="!isCollapsed" class="checklist-content">

      <!-- 搜索栏 -->
      <div class="search-bar">
        <el-input
          v-model="searchKeyword"
          placeholder="搜索清单项..."
          clearable
          class="search-input"
          @input="onSearchInput"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-button
          class="toggle-btn"
          :title="allExpanded ? '全部折叠' : '全部展开'"
          @click="toggleAll"
        >
          <el-icon>
            <component :is="allExpanded ? 'ArrowDown' : 'ArrowRight'" />
          </el-icon>
        </el-button>
      </div>

      <!-- 上下分屏主体 -->
      <div class="panels-wrapper" :style="{ height: panelsHeight }">

        <!-- 上：工程量清单 -->
        <div class="panel panel--bill">
          <div class="panel-header">
            <el-icon class="panel-icon"><Tickets /></el-icon>
            <span class="panel-title">工程量清单</span>
            <span class="panel-count">{{ flatDisplayList.length }}</span>
          </div>

          <div class="bill-table-wrap">
            <table class="bill-table">
              <thead>
                <tr>
                  <th class="col-expand"></th>
                  <th class="col-name">名称</th>
                  <th class="col-quantity">工程量</th>
                  <th class="col-unit">单位</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="node in flatDisplayList"
                  :key="node.id"
                  :class="{
                    'row--active': activeId === node.id,
                    'row--leaf': node.isLeaf,
                    'row--empty': flatDisplayList.length === 0,
                  }"
                  @click="selectNode(node)"
                >
                  <!-- 展开/折叠指示器 -->
                  <td class="col-expand">
                    <span
                      v-if="!node.isLeaf"
                      class="expand-indicator"
                      :class="{ 'is-expanded': expandedIdsSet.has(node.id) }"
                    >
                      <el-icon class="expand-icon"><ArrowRight /></el-icon>
                    </span>
                    <span v-else class="expand-dot"></span>
                  </td>
                  <!-- 名称（带层级缩进） -->
                  <td class="col-name">
                    <span
                      class="node-indent"
                      :style="{ paddingLeft: `${node.level * 16 + 4}px` }"
                    ></span>
                    <span class="node-name" :title="node.name">{{ node.name }}</span>
                  </td>
                  <!-- 工程量 -->
                  <td class="col-quantity">
                    <span v-if="node.isLeaf" class="quantity-val">{{ node.quantity ?? '—' }}</span>
                    <span v-else class="quantity-sub"></span>
                  </td>
                  <!-- 单位 -->
                  <td class="col-unit">
                    <span v-if="node.isLeaf" class="unit-val">{{ node.unit ?? '—' }}</span>
                  </td>
                </tr>

                <!-- 空状态 -->
                <tr v-if="flatDisplayList.length === 0">
                  <td colspan="4" class="empty-cell">
                    <div class="empty-state">
                      <el-icon class="empty-icon"><Tickets /></el-icon>
                      <span>{{ searchKeyword ? '未找到匹配的清单项' : '暂无工程量清单数据' }}</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Splitter -->
        <div
          class="splitter"
          @mousedown="startDrag"
          title="拖拽调整高度"
        ></div>

        <!-- 下：构件属性 -->
        <div class="panel panel--props">
          <div class="panel-header">
            <el-icon class="panel-icon"><Document /></el-icon>
            <span class="panel-title">构件属性</span>
          </div>

          <div class="props-table-wrap">
            <!-- 有选中节点时展示属性表 -->
            <table v-if="activeNode" class="props-table">
              <tbody>
                <tr
                  v-for="prop in activeProps"
                  :key="prop.key"
                  :class="{ 'prop-row--highlight': prop.highlight }"
                >
                  <td class="prop-key">{{ prop.key }}</td>
                  <td class="prop-val" :title="String(prop.value)">{{ prop.value }}</td>
                </tr>
              </tbody>
            </table>

            <!-- 无选中节点时展示空状态 -->
            <div v-else class="props-empty">
              <el-icon class="props-empty-icon"><Document /></el-icon>
              <span>请从上方清单选择构件查看属性</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  reactive,
  ref,
  watch,
} from 'vue'
import {
  Fold,
  Search,
  Tickets,
  Document,
  ArrowRight,
} from '@element-plus/icons-vue'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BillNode {
  id: string
  name: string
  quantity?: number
  unit?: string
  /** 层级深度，从 0 开始 */
  level: number
  isLeaf: boolean
  /** 扁平列表中的索引，用于搜索定位 */
  flatIndex?: number
  /** 关联的图元信息（由父组件补充） */
  elementId?: string
  coordinates?: { x: number; y: number }
  /** 构件条数 */
  count?: number
  /** 额外属性，展开后传给构件属性面板 */
  properties?: Record<string, string | number | boolean>
  children?: BillNode[]
}

export interface PropertyItem {
  key: string
  value: string | number | boolean
  highlight?: boolean
}

// ─── Props & Emits ────────────────────────────────────────────────────────────

const props = defineProps<{
  collapsed?: boolean
  /** 工程量清单树形数据 */
  treeData: BillNode[]
}>()

const emit = defineEmits<{
  /** 折叠状态双向绑定 */
  'update:collapsed': [value: boolean]
  /** 节点选中事件 — 将选中构件的图元 ID 或坐标传出，供父组件驱动 CAD 视图定位 */
  'node-select': [node: BillNode]
}>()

// ─── 折叠状态 ────────────────────────────────────────────────────────────────

/** 本地折叠状态，响应外部 collapsed 变化 */
const isCollapsed = ref(props.collapsed ?? false)

watch(
  () => props.collapsed,
  (val) => { isCollapsed.value = val ?? false },
)

function toggleCollapse() {
  isCollapsed.value = !isCollapsed.value
  emit('update:collapsed', isCollapsed.value)
}

// ─── 搜索 ────────────────────────────────────────────────────────────────────

const searchKeyword = ref('')

watch(searchKeyword, () => {
  if (searchKeyword.value.trim()) {
    expandMatchedNodes(props.treeData, searchKeyword.value.trim().toLowerCase())
  }
})

// ─── 展开/折叠 ────────────────────────────────────────────────────────────────

/** 当前展开的节点 ID 集合 */
const expandedIdsSet = reactive(new Set<string>())

/** 所有节点是否均已展开 */
const allExpanded = computed(() => {
  const allLeafIds = new Set<string>()
  const collectLeaves = (nodes: BillNode[]) => {
    for (const n of nodes) {
      if (n.isLeaf) allLeafIds.add(n.id)
      else if (n.children?.length) collectLeaves(n.children)
    }
  }
  collectLeaves(props.treeData)
  return allLeafIds.size > 0 && [...allLeafIds].every((id) => expandedIdsSet.has(id))
})

function toggleAll() {
  if (allExpanded.value) {
    expandedIdsSet.clear()
  }
  else {
    const expandAll = (nodes: BillNode[]) => {
      for (const n of nodes) {
        if (!n.isLeaf) {
          expandedIdsSet.add(n.id)
          if (n.children?.length) expandAll(n.children)
        }
      }
    }
    expandAll(props.treeData)
  }
}

function toggleNode(id: string) {
  if (expandedIdsSet.has(id)) expandedIdsSet.delete(id)
  else expandedIdsSet.add(id)
}

// ─── 搜索自动展开 ────────────────────────────────────────────────────────────

/**
 * 搜索关键词变化时，自动展开所有包含命中项的祖先节点，
 * 递归检查子树是否有匹配，并将路径上的所有祖先加入 expandedIdsSet。
 */
function expandMatchedNodes(nodes: BillNode[], kw: string) {
  for (const node of nodes) {
    const selfMatch = node.name.toLowerCase().includes(kw)
    if (selfMatch) {
      // 找到命中节点后，递归向上展开（通过父节点链层层加入 set）
      expandAncestors(node)
    }
    if (node.children?.length) expandMatchedNodes(node.children, kw)
  }
}

/** 将 node 及其所有祖先节点加入 expandedIdsSet */
function expandAncestors(node: BillNode) {
  const findPath = (nodes: BillNode[], target: BillNode, path: BillNode[]): BillNode[] | null => {
    for (const n of nodes) {
      if (n.id === target.id) return [...path, n]
      if (n.children?.length) {
        const result = findPath(n.children, target, [...path, n])
        if (result) return result
      }
    }
    return null
  }
  const path = findPath(props.treeData, node, [])
  if (path) path.forEach((n) => expandedIdsSet.add(n.id))
}

/** 将树递归平铺为带 level 标记的数组；只包含展开节点 */
const flatTree = computed<BillNode[]>(() => {
  const result: BillNode[] = []
  const walk = (nodes: BillNode[], level: number) => {
    for (const n of nodes) {
      result.push({ ...n, level })
      if (!n.isLeaf && expandedIdsSet.has(n.id) && n.children?.length) {
        walk(n.children, level + 1)
      }
    }
  }
  walk(props.treeData, 0)
  return result
})

/** 经过搜索过滤后的展示列表 */
const flatDisplayList = computed<BillNode[]>(() => {
  if (!searchKeyword.value.trim()) return flatTree.value

  const kw = searchKeyword.value.trim().toLowerCase()
  const result: BillNode[] = []
  const walk = (nodes: BillNode[], level: number) => {
    for (const n of nodes) {
      const childMatch = n.children?.length
        ? hasDescendantMatch(n.children, kw)
        : false
      const selfMatch = n.name.toLowerCase().includes(kw)
      if (selfMatch || childMatch) {
        result.push({ ...n, level })
        if ((selfMatch || expandedIdsSet.has(n.id)) && n.children?.length) {
          walk(n.children, level + 1)
        }
      }
    }
  }
  walk(props.treeData, 0)
  return result
})

function hasDescendantMatch(nodes: BillNode[], kw: string): boolean {
  for (const n of nodes) {
    if (n.name.toLowerCase().includes(kw)) return true
    if (n.children?.length && hasDescendantMatch(n.children, kw)) return true
  }
  return false
}

// ─── 选中状态 ────────────────────────────────────────────────────────────────

const activeId = ref<string | null>(null)
const activeNode = ref<BillNode | null>(null)

function selectNode(node: BillNode) {
  // 非叶子节点点击时切换展开状态
  if (!node.isLeaf) {
    toggleNode(node.id)
    return
  }

  activeId.value = node.id
  activeNode.value = node
  emit('node-select', node)
}

// ─── 构件属性表 ──────────────────────────────────────────────────────────────

const activeProps = computed<PropertyItem[]>(() => {
  if (!activeNode.value) return []
  const p = activeNode.value.properties ?? {}
  const entries = [
    { key: '名称',        value: activeNode.value.name,       highlight: true  },
    { key: '规格型号',    value: p['spec'] ?? p['规格型号'] ?? '—', highlight: false },
    { key: '计量单位',    value: activeNode.value.unit ?? '—',   highlight: false },
    { key: '工程量',      value: activeNode.value.quantity ?? '—', highlight: true  },
    { key: '计算式',      value: p['formula'] ?? p['计算式'] ?? '—', highlight: false },
    { key: '所属系统',    value: p['system'] ?? p['所属系统'] ?? '—', highlight: false },
    { key: '材质',        value: p['material'] ?? p['材质'] ?? '—',  highlight: false },
    { key: '图层',        value: p['layer'] ?? p['图层'] ?? '—',     highlight: false },
  ]
  return entries.filter((e) => e.value !== '—')
})

// ─── Splitter 拖拽 ───────────────────────────────────────────────────────────

const panelsHeight = ref('calc(100vh - 80px)')
const SPLITTER_HEIGHT = 8

function startDrag(e: MouseEvent) {
  e.preventDefault()
  const wrapper = (e.currentTarget as HTMLElement).previousElementSibling as HTMLElement | null
  if (!wrapper) return
  const wrapperTop = wrapper.getBoundingClientRect().top + 80 // 80 = header height
  const wrapperHeight = wrapper.getBoundingClientRect().height

  const onMove = (ev: MouseEvent) => {
    const offsetY = ev.clientY - wrapperTop
    const ratio = Math.min(0.85, Math.max(0.25, offsetY / wrapperHeight))
    const totalH = wrapperHeight - SPLITTER_HEIGHT
    panelsHeight.value = `${totalH}px`
    ;(wrapper as HTMLElement).style.setProperty(
      '--bill-height',
      `${Math.round(ratio * totalH)}px`,
    )
  }

  const onUp = () => {
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onUp)
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }

  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
  document.body.style.cursor = 'row-resize'
  document.body.style.userSelect = 'none'
}

function onSearchInput() {
  // 搜索时重置滚动位置
}
</script>

<style scoped>
/* ── 左侧侧边栏容器 ─────────────────────────────────────────────────────── */
.checklist-sidebar {
  width: 400px;
  height: 100vh;
  background-color: #ffffff;
  border-right: 1px solid #e8e8e8;
  display: flex;
  flex-direction: column;
  transition: width 0.3s ease;
  z-index: 100;
  flex-shrink: 0;
}

.checklist-sidebar.collapsed {
  width: 56px;
}

/* ── 侧边栏顶部操作条 ───────────────────────────────────────────────────── */
.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 16px;
  border-bottom: 1px solid #f0f0f0;
  height: 32px;
  flex-shrink: 0;
}

.toggle-sidebar-btn {
  font-size: 20px;
  color: #666;
  cursor: pointer;
  padding: 4px;
  transition: color 0.2s, transform 0.3s;
}

.toggle-sidebar-btn:hover {
  color: #3761ff;
}

.toggle-sidebar-btn.is-collapsed {
  transform: rotate(180deg);
}

/* ── 主内容区 ────────────────────────────────────────────────────────────── */
.checklist-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0;
}

/* ── 搜索栏 ─────────────────────────────────────────────────────────────── */
.search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-bottom: 1px solid #f0f0f0;
  flex-shrink: 0;
}

.search-input {
  flex: 1;
}

.search-input :deep(.el-input__wrapper) {
  border-radius: 8px;
  background-color: #f6f8fa;
  box-shadow: none;
  border: 1px solid transparent;
  transition: border-color 0.2s, background-color 0.2s;
}

.search-input :deep(.el-input__wrapper:hover),
.search-input :deep(.el-input__wrapper.is-focus) {
  border-color: #3761ff;
  background-color: #ffffff;
}

.search-input :deep(.el-input__inner) {
  font-size: 13px;
}

.toggle-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid #e8e8e8;
  border-radius: 8px;
  background: #fafafa;
  color: #666;
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;
}

.toggle-btn:hover {
  background: #f0f5ff;
  border-color: #3761ff;
  color: #3761ff;
}

/* ── 上下分屏容器 ───────────────────────────────────────────────────────── */
.panels-wrapper {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0;
}

/* ── Splitter ───────────────────────────────────────────────────────────── */
.splitter {
  height: 8px;
  flex-shrink: 0;
  background: transparent;
  cursor: row-resize;
  position: relative;
  transition: background 0.2s;
}

.splitter::after {
  content: '';
  position: absolute;
  left: 12px;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  height: 1px;
  background: #e8e8e8;
  pointer-events: none;
}

.splitter:hover::after {
  background: #3761ff;
}

/* ── 面板通用 ───────────────────────────────────────────────────────────── */
.panel {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-height: 0;
}

.panel--bill {
  flex: 1;
  --bill-height: 62%;
  height: var(--bill-height, 62%);
  flex-basis: var(--bill-height, 62%);
}

.panel--props {
  flex: 1;
  height: calc(100% - var(--bill-height, 62%) - 8px);
  flex-basis: calc(100% - var(--bill-height, 62%) - 8px);
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: linear-gradient(135deg, #f7f9ff 0%, #eef1fb 100%);
  border-bottom: 1px solid #e4e9ff;
  flex-shrink: 0;
}

.panel-icon {
  font-size: 14px;
  color: #3761ff;
}

.panel-title {
  font-size: 13px;
  font-weight: 600;
  color: #333;
  flex: 1;
}

.panel-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 18px;
  padding: 0 6px;
  background: #e8f0ff;
  border: 1px solid #c3d4ff;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: #3761ff;
}

/* ── 工程量清单表格 ────────────────────────────────────────────────────── */
.bill-table-wrap {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}

.bill-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  table-layout: fixed;
}

.bill-table thead th {
  position: sticky;
  top: 0;
  background: #fafafa;
  font-size: 12px;
  font-weight: 600;
  color: #888;
  padding: 6px 8px;
  text-align: left;
  border-bottom: 1px solid #f0f0f0;
  z-index: 1;
  letter-spacing: 0.2px;
}

.col-expand { width: 28px; }
.col-name   { width: auto; }
.col-quantity { width: 72px; text-align: right; }
.col-unit   { width: 52px; text-align: center; }

.bill-table tbody tr {
  cursor: pointer;
  transition: background 0.15s;
  border-bottom: 1px solid #f7f7f7;
}

.bill-table tbody tr:hover {
  background: #f7f9ff;
}

.bill-table tbody tr.row--active {
  background: #eef1fb;
}

.bill-table tbody tr.row--active:hover {
  background: #e8efff;
}

.bill-table tbody td {
  padding: 7px 4px 7px 0;
  vertical-align: middle;
  overflow: hidden;
}

/* 展开指示器 */
.expand-indicator {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  cursor: pointer;
  color: #999;
  transition: transform 0.2s, color 0.2s;
  flex-shrink: 0;
}

.expand-indicator.is-expanded {
  transform: rotate(90deg);
  color: #3761ff;
}

.expand-icon {
  font-size: 12px;
}

.expand-dot {
  display: inline-block;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #d9d9d9;
  margin-left: 8px;
  flex-shrink: 0;
}

.node-indent {
  display: inline-block;
  vertical-align: middle;
}

.node-name {
  display: inline-block;
  vertical-align: middle;
  font-size: 13px;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

.row--leaf .node-name {
  font-weight: 500;
}

.quantity-val {
  font-size: 13px;
  font-weight: 600;
  color: #3761ff;
  text-align: right;
  display: block;
}

.quantity-sub {
  font-size: 11px;
  color: #bbb;
  text-align: right;
  display: block;
}

.unit-val {
  font-size: 12px;
  color: #888;
  text-align: center;
  display: block;
}

/* 空状态 */
.empty-cell {
  padding: 0 !important;
  text-align: center;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 48px 16px;
  color: #bbb;
  font-size: 13px;
}

.empty-icon {
  font-size: 32px;
  color: #d9d9d9;
}

/* 滚动条 */
.bill-table-wrap::-webkit-scrollbar {
  width: 4px;
}
.bill-table-wrap::-webkit-scrollbar-track {
  background: transparent;
}
.bill-table-wrap::-webkit-scrollbar-thumb {
  background: #d9d9d9;
  border-radius: 4px;
}
.bill-table-wrap::-webkit-scrollbar-thumb:hover {
  background: #b0b0b0;
}

/* ── 构件属性表格 ────────────────────────────────────────────────────────── */
.props-table-wrap {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}

.props-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  table-layout: fixed;
}

.props-table tbody tr {
  border-bottom: 1px solid #f7f7f7;
  transition: background 0.15s;
}

.props-table tbody tr:hover {
  background: #f7f9ff;
}

.props-table tbody tr.prop-row--highlight {
  background: #f0f5ff;
}

.props-table tbody td {
  padding: 9px 12px;
  vertical-align: middle;
}

.prop-key {
  width: 80px;
  font-size: 12px;
  font-weight: 600;
  color: #888;
  letter-spacing: 0.2px;
  flex-shrink: 0;
}

.prop-val {
  font-size: 13px;
  color: #1a1a1a;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.prop-row--highlight .prop-val {
  color: #3761ff;
  font-weight: 600;
}

.props-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 48px 16px;
  color: #bbb;
  font-size: 13px;
}

.props-empty-icon {
  font-size: 32px;
  color: #d9d9d9;
}

.props-table-wrap::-webkit-scrollbar {
  width: 4px;
}
.props-table-wrap::-webkit-scrollbar-track {
  background: transparent;
}
.props-table-wrap::-webkit-scrollbar-thumb {
  background: #d9d9d9;
  border-radius: 4px;
}
.props-table-wrap::-webkit-scrollbar-thumb:hover {
  background: #b0b0b0;
}
</style>
