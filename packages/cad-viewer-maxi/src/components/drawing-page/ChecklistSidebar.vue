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
            <!-- 骨架屏加载动画 -->
            <div v-if="detailLoading" class="bill-skeleton">
              <div v-for="i in 8" :key="i" class="skeleton-row">
                <div class="skeleton-cell skeleton-cell--expand"></div>
                <div class="skeleton-cell skeleton-cell--name">
                  <div class="skeleton-line" :style="{ width: `${50 + (i * 7) % 40}%` }"></div>
                </div>
                <div class="skeleton-cell skeleton-cell--quantity">
                  <div class="skeleton-line skeleton-line--short"></div>
                </div>
                <div class="skeleton-cell skeleton-cell--unit">
                  <div class="skeleton-line skeleton-line--short"></div>
                </div>
              </div>
            </div>

            <!-- 实际表格 -->
            <table v-else class="bill-table">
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
            <!-- 加载状态 -->
            <span v-if="detailLoading" class="panel-loading">
              <el-icon class="spin-icon"><Loading /></el-icon>
            </span>
          </div>

          <div class="props-table-wrap">
            <!-- API 错误提示 -->
            <div v-if="detailError" class="props-error">
              <span>{{ detailError }}</span>
            </div>

            <!-- 有分组数据时展示明细列表 -->
            <template v-else-if="detailGroups.length > 0">
              <div
                v-for="(group, gi) in detailGroups"
                :key="gi"
                class="detail-group"
              >
                <div class="detail-group-header">
                  <span class="group-title">{{ group.componentName }}</span>
                  <span class="group-total">× {{ group.totalAmount }} {{ group.unit }}</span>
                </div>
                <table class="detail-table">
                  <tbody>
                    <tr v-for="item in group.details" :key="item.id" class="detail-row" @click="handleDetailClick(item)">
                      <td class="detail-id">{{ item.legend }}</td>
                      <td class="detail-info">
                        <span class="detail-name">{{ item.componentName }}</span>
                        <span v-if="item.model" class="detail-model">{{ item.model }}</span>
                      </td>
                      <td class="detail-amount">{{ item.amount }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </template>

            <!-- 有选中节点但无分组数据时展示属性表 -->
            <table v-else-if="activeNode" class="props-table">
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
  Loading,
} from '@element-plus/icons-vue'
import { getComponentDetail } from '../../api/project'
import type {
  ComponentDetailDto,
  ComponentDetailGroupResponse,
} from '../../api/project'
import { createLocationMarker, clearAllLocationMarkers, createLine, clearAllLines } from '../../composables/drawing-page'
import { AcApDocManager } from '@mlightcad/cad-simple-viewer'
import { AcGeBox2d } from '@mlightcad/data-model'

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
  projectId: number | null
  collapsed?: boolean
  /** 工程量清单树形数据 */
  treeData: BillNode[]
}>()

// ─── 默认全部展开 ─────────────────────────────────────────────────────────────

/**
 * 监听 treeData，当数据首次加载时自动展开所有非叶子节点，
 * 保证工程量清单一进入就呈现完全展开的状态。
 */
watch(
  () => props.treeData,
  (nodes) => {
    if (!nodes.length) return
    const expandAllNodes = (list: BillNode[]) => {
      for (const n of list) {
        if (!n.isLeaf) {
          expandedIdsSet.add(n.id)
          if (n.children?.length) expandAllNodes(n.children)
        }
      }
    }
    expandAllNodes(nodes)
  },
  { immediate: true },
)

const emit = defineEmits<{
  /** 折叠状态双向绑定 */
  'update:collapsed': [value: boolean]
  /** 节点选中事件 — 将选中构件的图元 ID 或坐标传出，供父组件驱动 CAD 视图定位 */
  'node-select': [node: BillNode]
  /** 构件明细条目选中事件 — 携带单条明细坐标，供 CAD 视图定位 */
  'detail-select': [detail: ComponentDetailDto]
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

const detailGroups = ref<ComponentDetailGroupResponse[]>([])
const detailLoading = ref(false)
const detailError = ref<string | null>(null)

async function loadComponentDetail(node: BillNode) {
  console.log('3. 当前 projectId:', props.projectId)

  if (!props.projectId) {
    console.warn('-> 拦截 B：projectId 为空，请求中止。')
    return
  }

  const p = node.properties ?? {}
  console.log('4. 节点携带的 properties:', p)

  const floorName = p['floorName'] as string | undefined

  if (!floorName) {
    console.warn('-> 拦截 C：当前节点的 properties 中没有 floorName 字段，API 要求必填，请求中止。')
    return
  }

  console.log('-> 校验全部通过，正式发起 /project/getComponentDetail 请求！')
  detailLoading.value = true
  detailError.value = null

  try {
    detailGroups.value = await getComponentDetail({
      projectId: props.projectId,
      floorName,
      componentName: (p['componentName'] as string | null) ?? node.name ?? null,
      componentType: (p['componentType'] as string | null) ?? null,
      specification: (p['specification'] as string) || (p['spec'] as string) || null,
      material: (p['material'] as string) || null,
    })
    console.log('-> 请求成功，返回数据:', detailGroups.value)
  }
  catch (err: unknown) {
    console.error('-> 请求抛出异常:', err)
    detailError.value = err instanceof Error ? err.message : '加载构件明细失败'
    detailGroups.value = []
  }
  finally {
    detailLoading.value = false
  }
}

function selectNode(node: BillNode) {
  console.log('--- 节点点击触发 ---')
  console.log('1. 选中的节点名:', node.name)
  console.log('2. 是否是叶子节点 (isLeaf):', node.isLeaf)

  if (!node.isLeaf) {
    toggleNode(node.id)
    console.warn('-> 拦截 A：这是一个父节点，只做折叠/展开，不发起请求。')
    return
  }

  activeId.value = node.id
  activeNode.value = node
  loadComponentDetail(node)
  emit('node-select', node)
}

// ─── 构件属性表 ──────────────────────────────────────────────────────────────

const activeProps = computed<PropertyItem[]>(() => {
  if (!activeNode.value) return []
  // 从 API 返回的分组数据直接取第一条记录的字段展示
  if (detailGroups.value.length > 0) {
    const g = detailGroups.value[0]
    return [
      { key: '构件名称',  value: g.componentName,  highlight: true  },
      { key: '构件类型',  value: g.componentType,  highlight: false },
      { key: '规格',      value: g.specification, highlight: false },
      { key: '材质',      value: g.material,      highlight: false },
      { key: '单位',      value: g.unit,          highlight: false },
      { key: '总数',      value: g.totalAmount,  highlight: true  },
    ]
  }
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

function handleDetailClick(detail: ComponentDetailDto) {
  console.log('--- 构件明细条目点击 ---')
  console.log('detail.center:', detail.center)
  console.log('detail.legend:', detail.legend)
  console.log('detail.componentName:', detail.componentName)

  if (!detail.center) {
    console.warn('-> center 字段为空，无法绘制')
    return
  }

  // 优先尝试解析两个坐标点（用于画线段）
  const dual = parseDualCenter(detail.center)
  if (dual) {
    console.log(`-> 解析为双坐标，绘制线段: (${dual[0].x}, ${dual[0].y}) → (${dual[1].x}, ${dual[1].y})`)
    clearAllLocationMarkers()
    clearAllLines()
    createLine({
      points: [dual[0], dual[1]],
      color: '#3761ff',
      layerName: 'detail_line',
    })
    console.log('-> 线段绘制完成')
    zoomToTwoPoints(dual[0], dual[1])
    emit('detail-select', detail)
    return
  }

  // 回退：解析单个坐标点，绘制 × 标记
  const single = parseSingleCenter(detail.center)
  if (!single) {
    console.warn('-> parseSingleCenter 解析失败，原始值:', detail.center)
    return
  }
  const [x, y] = single
  console.log(`-> 解析为单坐标，绘制标记: (${x}, ${y})`)
  clearAllLocationMarkers()
  clearAllLines()
  createLocationMarker({
    x,
    y,
    label: detail.legend ?? detail.componentName ?? '',
    color: '#3761ff',
  })
  console.log('-> 标记绘制完成')
  zoomToSinglePoint(x, y)
  emit('detail-select', detail)
}

function zoomToSinglePoint(x: number, y: number) {
  try {
    const view = AcApDocManager.instance.curView
    if (!view) {
      console.warn('-> zoomToSinglePoint: curView 不可用')
      return
    }
    const pad = 200
    const box = new AcGeBox2d()
    box.set({ x: x - pad, y: y - pad }, { x: x + pad, y: y + pad })
    view.zoomTo(box, 1)
    console.log(`-> 缩放完成，单点 (${x}, ${y})，pad=${pad}`)
  }
  catch (e) {
    console.warn('-> zoomToSinglePoint 失败:', e)
  }
}

function zoomToTwoPoints(p1: { x: number; y: number }, p2: { x: number; y: number }) {
  try {
    const view = AcApDocManager.instance.curView
    if (!view) {
      console.warn('-> zoomToTwoPoints: curView 不可用')
      return
    }
    const minX = Math.min(p1.x, p2.x)
    const minY = Math.min(p1.y, p2.y)
    const maxX = Math.max(p1.x, p2.x)
    const maxY = Math.max(p1.y, p2.y)
    const box = new AcGeBox2d()
    box.set({ x: minX, y: minY }, { x: maxX, y: maxY })
    view.zoomTo(box, 1)
    console.log(`-> 缩放完成，线段 [(${p1.x}, ${p1.y}) → (${p2.x}, ${p2.y})]`)
  }
  catch (e) {
    console.warn('-> zoomToTwoPoints 失败:', e)
  }
}

/** 解析单个坐标点 "(x, y)" 或 "x,y" */
function parseSingleCenter(center: string): [number, number] | null {
  const trimmed = center.trim()
  const match = trimmed.match(/^[\(\s]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\)\s]*$/)
  if (!match) return null
  const x = parseFloat(match[1])
  const y = parseFloat(match[2])
  if (isNaN(x) || isNaN(y)) return null
  return [x, y]
}

/** 解析两个坐标点 "(x1, y1), (x2, y2)" */
function parseDualCenter(center: string): [{ x: number; y: number }, { x: number; y: number }] | null {
  const trimmed = center.trim()
  const match = trimmed.match(
    /^[\(\s]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\)\s]*[\s,]+[\(\s]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\)\s]*$/,
  )
  if (!match) return null
  const x1 = parseFloat(match[1])
  const y1 = parseFloat(match[2])
  const x2 = parseFloat(match[3])
  const y2 = parseFloat(match[4])
  if (isNaN(x1) || isNaN(y1) || isNaN(x2) || isNaN(y2)) return null
  return [{ x: x1, y: y1 }, { x: x2, y: y2 }]
}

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

/* ── 骨架屏加载动画 ────────────────────────────────────────────────────── */
.bill-skeleton {
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skeleton-row {
  display: flex;
  align-items: center;
  gap: 0;
}

.skeleton-cell {
  display: flex;
  align-items: center;
}

.skeleton-cell--expand {
  width: 28px;
  flex-shrink: 0;
  padding-right: 0;
  justify-content: center;
}

.skeleton-cell--name {
  flex: 1;
  padding-right: 4px;
}

.skeleton-cell--quantity {
  width: 72px;
  text-align: right;
  padding-right: 4px;
  flex-shrink: 0;
  justify-content: flex-end;
}

.skeleton-cell--unit {
  width: 52px;
  text-align: center;
  flex-shrink: 0;
  justify-content: center;
}

.skeleton-line {
  height: 12px;
  border-radius: 4px;
  background: linear-gradient(
    90deg,
    #f0f2f5 25%,
    #e6e8eb 37%,
    #f0f2f5 63%
  );
  background-size: 400% 100%;
  animation: skeleton-shimmer 1.4s ease infinite;
}

.skeleton-line--short {
  width: 36px;
}

@keyframes skeleton-shimmer {
  0% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
}

.panel-loading {
  display: inline-flex;
  align-items: center;
}

.spin-icon {
  animation: spin 1s linear infinite;
  color: #3761ff;
  font-size: 14px;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
}

.props-error {
  padding: 12px 16px;
  color: #f56c6c;
  font-size: 12px;
}

/* 构件明细分组 */
.detail-group {
  border-bottom: 1px solid #f0f0f0;
  padding: 8px 0;
}

.detail-group:last-child {
  border-bottom: none;
}

.detail-group-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 12px 6px;
  background: #f7f9ff;
}

.group-title {
  font-size: 13px;
  font-weight: 600;
  color: #333;
}

.group-total {
  font-size: 12px;
  color: #3761ff;
  font-weight: 600;
}

.detail-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.detail-table tbody tr {
  border-bottom: 1px solid #f7f7f7;
}

.detail-table tbody tr:last-child {
  border-bottom: none;
}

.detail-table tbody tr.detail-row {
  cursor: pointer;
}

.detail-table tbody tr.detail-row:hover {
  background: #f0f5ff;
}

.detail-table td {
  padding: 5px 12px;
  vertical-align: middle;
}

.detail-id {
  width: 56px;
  color: #888;
  font-size: 11px;
  text-align: center;
}

.detail-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.detail-name {
  color: #333;
  font-size: 12px;
}

.detail-model {
  color: #999;
  font-size: 11px;
}

.detail-amount {
  width: 40px;
  text-align: right;
  font-weight: 600;
  color: #3761ff;
  font-size: 12px;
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
